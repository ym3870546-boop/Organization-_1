import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { DocumentChunk, DocumentManifest } from '../types/bunyan';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

// 800KB slice limit to remain safely below Firestore's 1MB document cap
export const CHUNK_SIZE_BYTES = 800 * 1024;

// Local in-memory / session cache for fast preview and offline fallback
const localManifestCache = new Map<string, DocumentManifest>();
const localChunkCache = new Map<string, string[]>();

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function storeChunkedFile(
  projectId: string,
  file: File
): Promise<{ manifest: DocumentManifest; dataUrl: string }> {
  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const mimeType = file.type || 'application/octet-stream';
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const manifestId = sanitizeId(`man-${projectId}-${Date.now()}`);
  const chunks: string[] = [];
  for (let offset = 0; offset < base64.length; offset += CHUNK_SIZE_BYTES) {
    chunks.push(base64.slice(offset, offset + CHUNK_SIZE_BYTES));
  }
  if (chunks.length === 0) {
    chunks.push('');
  }

  const ownerId = auth.currentUser?.uid || 'local-demo-user';
  const manifest: DocumentManifest = {
    id: manifestId,
    ownerId,
    projectId: sanitizeId(projectId),
    fileName: file.name.slice(0, 250),
    mimeType: mimeType.slice(0, 120),
    totalSize: file.size || base64.length,
    chunkCount: chunks.length,
    createdAt: new Date().toISOString(),
  };

  localManifestCache.set(manifestId, manifest);
  localChunkCache.set(manifestId, chunks);

  // Persist to Firestore if authenticated with verified email
  if (auth.currentUser && auth.currentUser.emailVerified) {
    const manifestPath = `document_manifests/${manifestId}`;
    try {
      await setDoc(doc(db, 'document_manifests', manifestId), {
        id: manifest.id,
        ownerId: auth.currentUser.uid,
        projectId: manifest.projectId,
        fileName: manifest.fileName,
        mimeType: manifest.mimeType,
        totalSize: manifest.totalSize,
        chunkCount: manifest.chunkCount,
        createdAt: serverTimestamp(),
      });

      for (let i = 0; i < chunks.length; i++) {
        const chunkId = sanitizeId(`${manifestId}-chk-${i}`);
        const chunkPayload: DocumentChunk = {
          id: chunkId,
          ownerId: auth.currentUser.uid,
          manifestId,
          chunkIndex: i,
          data: chunks[i],
        };
        await setDoc(doc(db, 'document_chunks', chunkId), chunkPayload);
      }
    } catch (err) {
      // Preserve local preview & session cache even if cloud upload is deferred (e.g., parent project not pushed yet)
      try {
        handleFirestoreError(err, OperationType.WRITE, manifestPath);
      } catch {
        // Logged via handleFirestoreError; local dataUrl remains immediately usable
      }
    }
  }

  return { manifest, dataUrl };
}

export async function loadChunkedFileBytes(manifestId: string): Promise<Uint8Array | null> {
  const cachedChunks = localChunkCache.get(manifestId);
  if (cachedChunks) {
    return base64ToUint8Array(cachedChunks.join(''));
  }

  if (!auth.currentUser) {
    return null;
  }

  const chunksPath = 'document_chunks';
  try {
    const q = query(
      collection(db, chunksPath),
      where('ownerId', '==', auth.currentUser.uid),
      where('manifestId', '==', manifestId)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const docs = snap.docs
      .map((d) => d.data() as DocumentChunk)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
    const joined = docs.map((d) => d.data).join('');
    localChunkCache.set(
      manifestId,
      docs.map((d) => d.data)
    );
    return base64ToUint8Array(joined);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, chunksPath);
    } catch {
      return null;
    }
  }
}
