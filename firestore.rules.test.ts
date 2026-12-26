import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

describe('Firestore Security Rules & Blueprint Audit (Dirty Dozen)', () => {
  it('enforces rules_version 2 and default-deny global safety net', () => {
    assert.match(rulesText, /rules_version\s*=\s*'2'/);
    assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    const paths = Object.keys(blueprint.firestore || {});
    assert.ok(paths.includes('/users/{userId}'));
    assert.ok(paths.includes('/projects/{projectId}'));
    assert.ok(paths.includes('/luts/{lutId}'));
    assert.ok(paths.includes('/shares/{shareId}'));
    assert.ok(paths.includes('/shares/{shareId}/comments/{commentId}'));

    assert.match(rulesText, /match \/users\/\{userId\}/);
    assert.match(rulesText, /match \/projects\/\{projectId\}/);
    assert.match(rulesText, /match \/luts\/\{lutId\}/);
    assert.match(rulesText, /match \/shares\/\{shareId\}/);
    assert.match(rulesText, /match \/comments\/\{commentId\}/);
  });

  it('blocks unverified email spoofing, blanket reads, and shadow field injections', () => {
    assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.doesNotMatch(rulesText, /allow\s+(read|list|get)\s*:\s*if\s+isSignedIn\(\)\s*;/);
    assert.match(rulesText, /allow\s+list\s*:\s*if\s+false\s*;/); // /users/{userId}
    assert.match(rulesText, /keys\(\)\.hasOnly\(/);
    assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  });

  it('enforces ID poisoning guards, string size bounds, and temporal integrity', () => {
    assert.match(rulesText, /function isValidId\(id\)/);
    assert.match(rulesText, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*request\.time/);
    assert.match(rulesText, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
    assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  });

  it('enforces Master Gate referential integrity and terminal state locking on review shares', () => {
    assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/projects\/\$\(incoming\(\)\.projectId\)\)/);
    assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/shares\/\$\(shareId\)\)/);
    assert.match(rulesText, /status\s*!=\s*'approved'/);
    assert.match(rulesText, /existing\(\)\.visibility\s*==\s*'shared'/);
    assert.match(rulesText, /incoming\(\)\.sessionOwnerId\s*==\s*get\(/);
    assert.match(rulesText, /incoming\(\)\.shareVisibility\s*==\s*get\(/);
    assert.match(rulesText, /incoming\(\)\.visibility\s*==\s*existing\(\)\.visibility/);
  });

  it('restricts stored thumbnails and review snapshots to safe base64 raster image data URLs', () => {
    assert.match(rulesText, /function isValidImageDataUrl\(url\)/);
    assert.match(rulesText, /data:image\/\(png\|jpeg\|jpg\|webp\|gif\);base64,/);
    assert.match(rulesText, /url\.size\(\)\s*<=\s*250000/);
  });
});
