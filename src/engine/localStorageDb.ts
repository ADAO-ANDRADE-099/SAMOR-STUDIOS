import type {
  AudioPoolTrack,
  CloudLutPreset,
  CloudProjectSummary,
  MediaAsset,
  ProjectState,
} from '../types/studio';

export const LOCAL_DB_NAME = 'aja_studios_local_v1';
export const LOCAL_DB_VERSION = 1;
export const PROJECT_BACKUP_SCHEMA_VERSION = 1;
export const DRAFT_META_KEY = 'active_project_draft';

export interface StoredLocalMedia {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'audio';
  mimeType: string;
  sizeBytes: number;
  duration: number;
  width?: number;
  height?: number;
  cameraProfile?: string;
  fps?: number;
  mood?: string;
  seed?: number;
  createdAt: string;
  blob: Blob;
}

export interface StoredLocalExport {
  id: string;
  projectName: string;
  fileName: string;
  platform: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
  blob: Blob;
}

export interface StoredLocalExportSummary {
  id: string;
  projectName: string;
  fileName: string;
  platform: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
}

export interface ProjectBackupMediaRef {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'audio';
  duration: number;
  width?: number;
  height?: number;
}

export interface ProjectBackupFile {
  schemaVersion: number;
  app: "AJ_D'ANDRADE STUDIOS";
  exportedAt: string;
  project: ProjectState;
  mediaManifest: ProjectBackupMediaRef[];
}

export type ParseBackupResult =
  | { ok: true; backup: ProjectBackupFile }
  | { ok: false; error: string };

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 100 || exp === 0 ? Math.round(val) : val.toFixed(1)} ${units[exp]}`;
}

/**
 * Generates a lightweight .json backup containing every cut, keyframe, subtitle,
 * transition, audio fade, and color grade. Strips ephemeral blob: URLs while keeping
 * media filenames/IDs inside mediaManifest so files can be relinked on another device.
 */
export function serializeProjectBackup(
  project: ProjectState,
  mediaAssets: MediaAsset[] = [],
  audioTracks: AudioPoolTrack[] = []
): string {
  const usedMediaIds = new Set(project.clips.map((c) => c.mediaId));
  const mediaManifest: ProjectBackupMediaRef[] = [];

  for (const asset of mediaAssets) {
    if (!asset.isBuiltIn && (usedMediaIds.has(asset.id) || asset.src.startsWith('blob:'))) {
      mediaManifest.push({
        id: asset.id,
        name: asset.name,
        kind: asset.type,
        duration: asset.duration,
        width: asset.width,
        height: asset.height,
      });
    }
  }

  for (const track of audioTracks) {
    if (track.src && track.src.startsWith('blob:')) {
      mediaManifest.push({
        id: track.id,
        name: track.name,
        kind: 'audio',
        duration: track.duration,
      });
    }
  }

  const sanitizedProject: ProjectState = {
    ...project,
    clips: project.clips.map((clip) => ({
      ...clip,
      src: clip.src.startsWith('blob:') ? `local-media://${clip.mediaId}` : clip.src,
    })),
    audioClips: project.audioClips.map((audio) => ({
      ...audio,
      src:
        audio.src && audio.src.startsWith('blob:')
          ? `local-audio://${audio.id}`
          : audio.src,
    })),
  };

  const payload: ProjectBackupFile = {
    schemaVersion: PROJECT_BACKUP_SCHEMA_VERSION,
    app: "AJ_D'ANDRADE STUDIOS",
    exportedAt: new Date().toISOString(),
    project: sanitizedProject,
    mediaManifest,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and validates an imported .json project file created by "Exportar Projeto".
 * Pure function suitable for unit testing and client-side import.
 */
export function parseAndValidateProjectBackup(rawJson: string): ParseBackupResult {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'O arquivo JSON está vazio.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'JSON inválido ou corrompido.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  const record = parsed as Record<string, unknown>;
  // Support both wrapped backup format and raw ProjectState JSON
  const candidateProject = (
    record.project && typeof record.project === 'object' ? record.project : record
  ) as Partial<ProjectState>;

  if (
    typeof candidateProject.name !== 'string' ||
    !Array.isArray(candidateProject.clips) ||
    !candidateProject.aspectRatio
  ) {
    return {
      ok: false,
      error: "Este arquivo não contém um projeto válido do AJ_D'ANDRADE STUDIOS.",
    };
  }

  const normalizedProject: ProjectState = {
    id:
      typeof candidateProject.id === 'string' && candidateProject.id.trim()
        ? candidateProject.id
        : `proj_${Date.now()}`,
    name: candidateProject.name.trim() || 'Projeto Importado',
    aspectRatio: candidateProject.aspectRatio,
    fps:
      typeof candidateProject.fps === 'number' && Number.isFinite(candidateProject.fps)
        ? candidateProject.fps
        : 30,
    clips: candidateProject.clips,
    textOverlays: Array.isArray(candidateProject.textOverlays)
      ? candidateProject.textOverlays
      : [],
    subtitles: Array.isArray(candidateProject.subtitles)
      ? candidateProject.subtitles
      : [],
    audioClips: Array.isArray(candidateProject.audioClips)
      ? candidateProject.audioClips
      : [],
    autoAudioFades:
      typeof candidateProject.autoAudioFades === 'boolean'
        ? candidateProject.autoAudioFades
        : true,
    autoAudioFadeDuration:
      typeof candidateProject.autoAudioFadeDuration === 'number'
        ? candidateProject.autoAudioFadeDuration
        : 0.08,
    updatedAt: new Date().toISOString(),
  };

  const manifestRaw = Array.isArray(record.mediaManifest) ? record.mediaManifest : [];
  const mediaManifest: ProjectBackupMediaRef[] = manifestRaw
    .filter(
      (item): item is ProjectBackupMediaRef =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ProjectBackupMediaRef).id === 'string' &&
        typeof (item as ProjectBackupMediaRef).name === 'string'
    )
    .map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.kind === 'audio' || item.kind === 'image' ? item.kind : 'video',
      duration: typeof item.duration === 'number' ? item.duration : 6,
      width: typeof item.width === 'number' ? item.width : undefined,
      height: typeof item.height === 'number' ? item.height : undefined,
    }));

  return {
    ok: true,
    backup: {
      schemaVersion:
        typeof record.schemaVersion === 'number'
          ? record.schemaVersion
          : PROJECT_BACKUP_SCHEMA_VERSION,
      app: "AJ_D'ANDRADE STUDIOS",
      exportedAt:
        typeof record.exportedAt === 'string'
          ? record.exportedAt
          : new Date().toISOString(),
      project: normalizedProject,
      mediaManifest,
    },
  };
}

export function sanitizeProjectFileName(name: string, ext: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'aja-projeto'}.${ext.replace(/^\./, '')}`;
}

export function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function'
  );
}

export function isWebCodecsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder === 'function' &&
    typeof (window as unknown as { VideoDecoder?: unknown }).VideoDecoder === 'function'
  );
}

export function isServiceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export async function getDeviceStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  supported: boolean;
}> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== 'function'
  ) {
    return { usageBytes: 0, quotaBytes: 0, supported: false };
  }
  try {
    const estimate = await navigator.storage.estimate();
    return {
      usageBytes: estimate.usage || 0,
      quotaBytes: estimate.quota || 0,
      supported: true,
    };
  } catch {
    return { usageBytes: 0, quotaBytes: 0, supported: false };
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openLocalDb(): Promise<IDBDatabase> {
  if (!isIndexedDbSupported()) {
    return Promise.reject(new Error('IndexedDB indisponível neste navegador.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = window.indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('mediaBlobs')) {
        db.createObjectStore('mediaBlobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('luts')) {
        db.createObjectStore('luts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('exports')) {
        db.createObjectStore('exports', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Falha ao abrir banco local IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTx<T>(
  storeName: 'projects' | 'mediaBlobs' | 'luts' | 'exports' | 'meta',
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openLocalDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error(`IndexedDB error in ${storeName}`));
      })
  );
}

// ---------- Projects Store ----------
export async function saveLocalProjectSummary(
  project: ProjectState,
  thumbnailDataUrl?: string | null
): Promise<CloudProjectSummary> {
  const totalDuration = project.clips.reduce(
    (max, clip) => Math.max(max, clip.startTime + clip.duration),
    0
  );
  const now = new Date().toISOString();
  const projectCopy: ProjectState = {
    ...project,
    updatedAt: now,
    cloudSyncedAt: now,
  };
  const summary: CloudProjectSummary = {
    id: projectCopy.id,
    name: projectCopy.name,
    aspectRatio: projectCopy.aspectRatio,
    fps: projectCopy.fps,
    clipCount: projectCopy.clips.length,
    totalDuration,
    thumbnailDataUrl: thumbnailDataUrl || undefined,
    updatedAt: now,
    project: projectCopy,
  };
  await runTx('projects', 'readwrite', (s) => s.put(summary));
  return summary;
}

export async function listLocalProjects(): Promise<CloudProjectSummary[]> {
  try {
    const items = (await runTx('projects', 'readonly', (s) =>
      s.getAll()
    )) as CloudProjectSummary[];
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function deleteLocalProject(id: string): Promise<void> {
  await runTx('projects', 'readwrite', (s) => s.delete(id));
}

// ---------- Active Draft Snapshot ----------
export async function saveDraftSnapshotLocal(project: ProjectState): Promise<void> {
  try {
    await runTx('meta', 'readwrite', (s) =>
      s.put({ key: DRAFT_META_KEY, value: project, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Silent fallback
  }
}

export async function loadDraftSnapshotLocal(): Promise<ProjectState | null> {
  try {
    const row = (await runTx('meta', 'readonly', (s) =>
      s.get(DRAFT_META_KEY)
    )) as { key: string; value?: ProjectState } | undefined;
    return row?.value && Array.isArray(row.value.clips) ? row.value : null;
  } catch {
    return null;
  }
}

// ---------- Media Blobs Store (videos, images, audio) ----------
export async function saveLocalMediaBlob(entry: StoredLocalMedia): Promise<void> {
  await runTx('mediaBlobs', 'readwrite', (s) => s.put(entry));
}

export async function listLocalMediaBlobs(): Promise<StoredLocalMedia[]> {
  try {
    const items = (await runTx('mediaBlobs', 'readonly', (s) =>
      s.getAll()
    )) as StoredLocalMedia[];
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function deleteLocalMediaBlob(id: string): Promise<void> {
  await runTx('mediaBlobs', 'readwrite', (s) => s.delete(id));
}

export async function clearAllLocalMediaBlobs(): Promise<void> {
  await runTx('mediaBlobs', 'readwrite', (s) => s.clear());
}

// ---------- Local LUTs Store ----------
export async function saveLocalLut(lut: CloudLutPreset): Promise<void> {
  await runTx('luts', 'readwrite', (s) => s.put(lut));
}

export async function listLocalLuts(): Promise<CloudLutPreset[]> {
  try {
    const items = (await runTx('luts', 'readonly', (s) => s.getAll())) as CloudLutPreset[];
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function deleteLocalLut(id: string): Promise<void> {
  await runTx('luts', 'readwrite', (s) => s.delete(id));
}

// ---------- Local Exports Store ----------
export async function saveLocalExportBlob(entry: StoredLocalExport): Promise<void> {
  await runTx('exports', 'readwrite', (s) => s.put(entry));
}

export async function listLocalExportSummaries(): Promise<StoredLocalExportSummary[]> {
  try {
    const items = (await runTx('exports', 'readonly', (s) =>
      s.getAll()
    )) as StoredLocalExport[];
    return items
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ blob: _blob, ...summary }) => summary);
  } catch {
    return [];
  }
}

export async function getLocalExportBlob(id: string): Promise<StoredLocalExport | null> {
  try {
    const row = (await runTx('exports', 'readonly', (s) => s.get(id))) as
      | StoredLocalExport
      | undefined;
    return row || null;
  } catch {
    return null;
  }
}

export async function deleteLocalExportBlob(id: string): Promise<void> {
  await runTx('exports', 'readwrite', (s) => s.delete(id));
}

// ---------- File System Access API Helpers (with mobile/Safari fallback) ----------
interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: Array<{ description?: string; accept: Record<string, string[]> }>;
}

interface OpenFilePickerOptions {
  multiple?: boolean;
  types?: Array<{ description?: string; accept: Record<string, string[]> }>;
}

interface FileSystemWritableStream {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<FileSystemWritableStream>;
  getFile: () => Promise<File>;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, 4000);
}

export async function saveBlobWithPicker(
  blob: Blob,
  suggestedName: string,
  description: string,
  mimeType: string,
  extensions: string[]
): Promise<'saved-picker' | 'downloaded' | 'cancelled'> {
  const win = window as unknown as {
    showSaveFilePicker?: (opts: SaveFilePickerOptions) => Promise<FileSystemFileHandleLike>;
  };

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description,
            accept: { [mimeType]: extensions },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'saved-picker';
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to standard download on security/iframe restrictions
    }
  }

  triggerBlobDownload(blob, suggestedName);
  return 'downloaded';
}

export async function openJsonWithPicker(): Promise<{
  fileName: string;
  content: string;
} | null> {
  const win = window as unknown as {
    showOpenFilePicker?: (opts: OpenFilePickerOptions) => Promise<FileSystemFileHandleLike[]>;
  };

  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const [handle] = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: "Projeto AJ_D'ANDRADE STUDIOS (.json)",
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      if (!handle) return null;
      const file = await handle.getFile();
      return { fileName: file.name, content: await file.text() };
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return null;
      }
      // Fall through to <input type="file">
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.onchange = async () => {
      const file = input.files?.[0];
      document.body.removeChild(input);
      if (!file) {
        resolve(null);
        return;
      }
      const content = await file.text();
      resolve({ fileName: file.name, content });
    };
    input.oncancel = () => {
      if (document.body.contains(input)) document.body.removeChild(input);
      resolve(null);
    };
    document.body.appendChild(input);
    input.click();
  });
}
