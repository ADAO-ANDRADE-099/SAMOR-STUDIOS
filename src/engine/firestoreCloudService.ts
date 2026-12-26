import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AspectRatioPreset,
  CloudLutPreset,
  CloudProjectSummary,
  CloudReviewSession,
  ColorGrade,
  ProjectState,
  ReviewComment,
} from '../types/studio';

const VALID_ASPECT_RATIOS: AspectRatioPreset[] = ['16:9', '9:16', '1:1', '4:5'];

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!cleaned) {
    return `${fallbackPrefix}_${Date.now()}`;
  }
  return cleaned;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function normalizeAspectRatio(ar: unknown): AspectRatioPreset {
  return VALID_ASPECT_RATIOS.includes(ar as AspectRatioPreset)
    ? (ar as AspectRatioPreset)
    : '9:16';
}

export function subscribeUserProjects(
  ownerId: string,
  onProjects: (projects: CloudProjectSummary[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const colPath = 'projects';
  const q = query(collection(db, colPath), where('ownerId', '==', ownerId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudProjectSummary[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          name: String(data.name || 'Projeto Sem Nome'),
          aspectRatio: normalizeAspectRatio(data.aspectRatio),
          fps: Number(data.fps || 30),
          clipCount: Number(data.clipCount || 0),
          totalDuration: Number(data.totalDuration || 0),
          thumbnailDataUrl:
            typeof data.thumbnailDataUrl === 'string' ? data.thumbnailDataUrl : undefined,
          updatedAt: timestampToIso(data.updatedAt),
          project: data.project as ProjectState,
        };
      });
      items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onProjects(items);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeUserLuts(
  ownerId: string,
  onLuts: (luts: CloudLutPreset[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const colPath = 'luts';
  const q = query(collection(db, colPath), where('ownerId', '==', ownerId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudLutPreset[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          name: String(data.name || 'Custom Look'),
          author: String(data.author || 'Creator'),
          category: String(data.category || 'Look Criador'),
          grade: data.grade as ColorGrade,
          createdAt: timestampToIso(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onLuts(items);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

async function compactImageDataUrl(dataUrl?: string | null, maxLength = 220000): Promise<string | undefined> {
  if (!dataUrl || typeof dataUrl !== 'string') return undefined;
  if (dataUrl.length <= maxLength) return dataUrl;
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return undefined;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 640;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const jpeg = c.toDataURL('image/jpeg', 0.72);
        resolve(jpeg.length <= maxLength ? jpeg : undefined);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

export function scopeProjectIdForUser(ownerId: string, rawProjectId?: string): string {
  const userTag = sanitizeFirestoreId(ownerId, 'u').slice(0, 12);
  const base = sanitizeFirestoreId(rawProjectId || `proj_${Date.now()}`, 'proj');
  const prefix = `u_${userTag}_`;
  if (base.startsWith(prefix)) {
    return base.slice(0, 120);
  }
  return sanitizeFirestoreId(`${prefix}${base}`, 'proj');
}

export async function saveProjectToFirestore(
  ownerId: string,
  project: ProjectState,
  thumbnailDataUrl?: string | null
): Promise<ProjectState> {
  const safeId = scopeProjectIdForUser(ownerId, project.id);
  const docPath = `projects/${safeId}`;
  const ref = doc(db, 'projects', safeId);

  const totalDuration = project.clips.reduce(
    (max, clip) => Math.max(max, clip.startTime + clip.duration),
    0
  );
  const nowIso = new Date().toISOString();
  const safeProject: ProjectState = stripUndefined({
    ...project,
    id: safeId,
    name: (project.name || "Projeto AJ_D'ANDRADE STUDIOS").trim().slice(0, 120) || "Projeto AJ_D'ANDRADE STUDIOS",
    aspectRatio: normalizeAspectRatio(project.aspectRatio),
    fps: Math.max(12, Math.min(120, Math.round(project.fps || 30))),
    updatedAt: nowIso,
    cloudSyncedAt: nowIso,
  });

  const safeThumb = await compactImageDataUrl(thumbnailDataUrl, 220000);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload: Record<string, unknown> = {
        id: safeId,
        ownerId,
        name: safeProject.name,
        aspectRatio: safeProject.aspectRatio,
        fps: safeProject.fps,
        clipCount: Math.min(500, safeProject.clips.length),
        totalDuration: Number(Math.max(0, Math.min(86400, totalDuration)).toFixed(2)),
        project: safeProject,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeThumb) {
        payload.thumbnailDataUrl = safeThumb;
      }
      await setDoc(ref, payload);
    } else {
      const patch: Record<string, unknown> = {
        name: safeProject.name,
        aspectRatio: safeProject.aspectRatio,
        fps: safeProject.fps,
        clipCount: Math.min(500, safeProject.clips.length),
        totalDuration: Number(Math.max(0, Math.min(86400, totalDuration)).toFixed(2)),
        project: safeProject,
        updatedAt: serverTimestamp(),
      };
      if (safeThumb) {
        patch.thumbnailDataUrl = safeThumb;
      }
      await updateDoc(ref, patch);
    }
    return safeProject;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteProjectFromFirestore(projectId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(projectId, 'proj');
  const docPath = `projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function saveLutToFirestore(
  ownerId: string,
  input: { name: string; author: string; category: string; grade: ColorGrade }
): Promise<void> {
  const lutId = sanitizeFirestoreId(`lut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const docPath = `luts/${lutId}`;
  try {
    await setDoc(doc(db, 'luts', lutId), {
      id: lutId,
      ownerId,
      name: (input.name || 'Custom Look').trim().slice(0, 80) || 'Custom Look',
      author: (input.author || 'Creator').trim().slice(0, 80) || 'Creator',
      category: (input.category || 'Look Criador').trim().slice(0, 60) || 'Look Criador',
      grade: stripUndefined(input.grade),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteLutFromFirestore(lutId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(lutId, 'lut');
  const docPath = `luts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'luts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function createReviewShareInFirestore(
  ownerId: string,
  project: ProjectState,
  input: {
    duration: number;
    snapshotDataUrl: string;
    gradeSummary: string;
  }
): Promise<CloudReviewSession> {
  const syncedProject = await saveProjectToFirestore(ownerId, project, input.snapshotDataUrl);
  const shareId = sanitizeFirestoreId(`rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const docPath = `shares/${shareId}`;
  const safeSnapshot =
    (await compactImageDataUrl(input.snapshotDataUrl, 220000)) ||
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const safeGradeSummary = (input.gradeSummary || 'Rec.709 Natural').trim().slice(0, 120) || 'Rec.709 Natural';

  try {
    await setDoc(doc(db, 'shares', shareId), {
      shareId,
      ownerId,
      projectId: syncedProject.id,
      projectName: syncedProject.name.slice(0, 120),
      aspectRatio: normalizeAspectRatio(syncedProject.aspectRatio),
      duration: Math.max(0, Math.min(86400, Number(input.duration.toFixed(2)))),
      snapshotDataUrl: safeSnapshot,
      gradeSummary: safeGradeSummary,
      status: 'active',
      visibility: 'shared',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      shareId,
      ownerId,
      projectId: syncedProject.id,
      projectName: syncedProject.name,
      aspectRatio: normalizeAspectRatio(syncedProject.aspectRatio),
      duration: Number(input.duration.toFixed(2)),
      snapshotDataUrl: safeSnapshot,
      gradeSummary: safeGradeSummary,
      status: 'active',
      visibility: 'shared',
      comments: [],
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function loadReviewShareFromFirestore(
  shareId: string
): Promise<CloudReviewSession | null> {
  const safeShareId = sanitizeFirestoreId(shareId, 'rev');
  const docPath = `shares/${safeShareId}`;
  try {
    const snap = await getDoc(doc(db, 'shares', safeShareId));
    if (!snap.exists()) return null;
    const data = snap.data();
    const visibility = data.visibility === 'private' ? 'private' : 'shared';
    const ownerId = String(data.ownerId || '');

    const commentsRef = collection(db, 'shares', safeShareId, 'comments');
    const commentsQuery =
      visibility === 'shared'
        ? query(commentsRef, where('shareVisibility', '==', 'shared'), limit(100))
        : query(commentsRef, where('sessionOwnerId', '==', ownerId), limit(100));
    const commentsSnap = await getDocs(commentsQuery);
    const comments: ReviewComment[] = commentsSnap.docs
      .map((cDoc) => {
        const c = cDoc.data();
        return {
          id: String(c.id || cDoc.id),
          author: String(c.author || 'Revisor'),
          timecode: String(c.timecode || '00:00:00'),
          timeSeconds: Number(c.timeSeconds || 0),
          text: String(c.text || ''),
          createdAt: timestampToIso(c.createdAt),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return {
      shareId: String(data.shareId || safeShareId),
      ownerId,
      projectId: String(data.projectId || ''),
      projectName: String(data.projectName || 'Projeto'),
      aspectRatio: normalizeAspectRatio(data.aspectRatio),
      duration: Number(data.duration || 0),
      snapshotDataUrl: String(data.snapshotDataUrl || ''),
      gradeSummary: String(data.gradeSummary || 'Rec.709 Natural'),
      status: data.status === 'approved' ? 'approved' : 'active',
      visibility,
      comments,
      createdAt: timestampToIso(data.createdAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function addReviewCommentInFirestore(
  authorId: string,
  shareId: string,
  input: {
    author: string;
    timecode: string;
    timeSeconds: number;
    text: string;
    sessionOwnerId?: string;
    shareVisibility?: 'private' | 'shared';
  }
): Promise<ReviewComment> {
  const safeShareId = sanitizeFirestoreId(shareId, 'rev');
  const commentId = sanitizeFirestoreId(`cmt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
  const docPath = `shares/${safeShareId}/comments/${commentId}`;
  const safeAuthor = (input.author || 'Revisor').trim().slice(0, 80) || 'Revisor';
  const safeText = input.text.trim().slice(0, 600);
  const safeTimecode = (input.timecode || '00:00:00').trim().slice(0, 20) || '00:00:00';
  const safeTimeSeconds = Math.max(0, Math.min(86400, Number(input.timeSeconds || 0)));

  try {
    let sessionOwnerId = input.sessionOwnerId;
    let shareVisibility = input.shareVisibility;
    if (!sessionOwnerId || !shareVisibility) {
      const parentSnap = await getDoc(doc(db, 'shares', safeShareId));
      if (!parentSnap.exists()) {
        throw new Error('Review session not found.');
      }
      const pData = parentSnap.data();
      sessionOwnerId = String(pData.ownerId || '');
      shareVisibility = pData.visibility === 'private' ? 'private' : 'shared';
    }

    await setDoc(doc(db, 'shares', safeShareId, 'comments', commentId), {
      id: commentId,
      shareId: safeShareId,
      sessionOwnerId,
      shareVisibility,
      authorId,
      author: safeAuthor,
      timecode: safeTimecode,
      timeSeconds: safeTimeSeconds,
      text: safeText,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: commentId,
      author: safeAuthor,
      timecode: safeTimecode,
      timeSeconds: safeTimeSeconds,
      text: safeText,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function approveReviewShareInFirestore(shareId: string): Promise<void> {
  const safeShareId = sanitizeFirestoreId(shareId, 'rev');
  const docPath = `shares/${safeShareId}`;
  try {
    await updateDoc(doc(db, 'shares', safeShareId), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
