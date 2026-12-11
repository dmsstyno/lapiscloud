import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase';
import {
  clearAllFileBlobs,
  deleteFileBlob,
  getFileBlob,
  saveFileBlob,
} from '../lib/indexedDb';
import { generateDefaultDataset, generateDemoBlobForSpec } from '../lib/defaultData';
import { getMimeType, validateUploadFile } from '../lib/fileGenerators';
import type {
  ActivityAction,
  ActivityLogRecord,
  BucketRecord,
  FileRecord,
  FolderRecord,
} from '../types/storage';

const LOCAL_STORAGE_KEY = 'educloud_local_state_v1';

export interface StorageSnapshot {
  buckets: BucketRecord[];
  folders: FolderRecord[];
  files: FileRecord[];
  activityLogs: ActivityLogRecord[];
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function sanitizeBucketSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63);
}

export function sanitizeFolderName(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9_\-. ]+/g, '_')
    .slice(0, 120);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const FIRESTORE_CHUNK_SIZE = 480_000;
const MAX_FIRESTORE_CHUNKS = 24;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, i + blockSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

async function saveCloudFileChunks(
  user: User,
  fileId: string,
  file: Blob,
  mimeType: string
): Promise<boolean> {
  if (!db) return false;
  const firestore = db;
  const buf = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buf);
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += FIRESTORE_CHUNK_SIZE) {
    chunks.push(base64.slice(i, i + FIRESTORE_CHUNK_SIZE));
  }
  if (chunks.length === 0 || chunks.length > MAX_FIRESTORE_CHUNKS) {
    return false;
  }

  await setDoc(doc(firestore, 'fileContents', fileId), {
    fileId,
    mimeType,
    chunkCount: chunks.length,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });

  for (let i = 0; i < chunks.length; i += 8) {
    const batch = writeBatch(firestore);
    const slice = chunks.slice(i, i + 8);
    slice.forEach((chunkData, offset) => {
      const idx = i + offset;
      batch.set(doc(firestore, 'fileContents', fileId, 'chunks', String(idx)), {
        index: idx,
        data: chunkData,
        ownerId: user.uid,
      });
    });
    await batch.commit();
  }
  return true;
}

async function loadCloudFileChunks(fileId: string, fallbackMime: string): Promise<Blob | null> {
  if (!db) return null;
  try {
    const manifestSnap = await getDoc(doc(db, 'fileContents', fileId));
    if (!manifestSnap.exists()) return null;
    const manifest = manifestSnap.data();
    const mimeType = String(manifest.mimeType || fallbackMime || 'application/octet-stream');
    const chunksSnap = await getDocs(collection(db, 'fileContents', fileId, 'chunks'));
    if (chunksSnap.empty) return null;
    const ordered = chunksSnap.docs
      .map((d) => d.data() as { index: number; data: string })
      .sort((a, b) => Number(a.index) - Number(b.index));
    const combinedBase64 = ordered.map((c) => c.data).join('');
    return base64ToBlob(combinedBase64, mimeType);
  } catch {
    return null;
  }
}

// ============================================================================
// 1. LOCAL DEMO MODE (localStorage metadata + IndexedDB binary blobs)
// ============================================================================

export async function loadLocalState(): Promise<StorageSnapshot> {
  const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as StorageSnapshot;
      if (Array.isArray(parsed.buckets) && parsed.buckets.length > 0) {
        return parsed;
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  const seeded = await generateDefaultDataset('local-admin', 'Administrator Kampus', true);
  saveLocalState(seeded);
  return seeded;
}

export function saveLocalState(snapshot: StorageSnapshot): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
}

export async function resetLocalDemoState(): Promise<StorageSnapshot> {
  await clearAllFileBlobs();
  localStorage.removeItem(LOCAL_STORAGE_KEY);
  return loadLocalState();
}

// ============================================================================
// 2. CLOUD STORAGE MODE (Cloud Firestore + Firebase Storage / IndexedDB)
// ============================================================================

export async function checkCloudSeedStatus(): Promise<boolean> {
  if (!db) return false;
  const path = 'system/seedStatus';
  try {
    const snap = await getDoc(doc(db, 'system', 'seedStatus'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadCloudState(): Promise<StorageSnapshot> {
  if (!db) throw new Error('Firestore belum diinisialisasi.');

  let buckets: BucketRecord[] = [];
  let folders: FolderRecord[] = [];
  let files: FileRecord[] = [];
  let activityLogs: ActivityLogRecord[] = [];

  try {
    const bucketsSnap = await getDocs(
      query(collection(db, 'buckets'), orderBy('createdAt', 'asc'), limit(100))
    );
    buckets = bucketsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || d.id),
        description: String(data.description || ''),
        ownerId: String(data.ownerId || ''),
        isDefault: Boolean(data.isDefault),
        quotaBytes: Number(data.quotaBytes || 5 * 1024 * 1024 * 1024),
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'buckets');
  }

  for (const b of buckets) {
    const folderPath = `buckets/${b.id}/folders`;
    try {
      const folderSnap = await getDocs(
        query(collection(db, 'buckets', b.id, 'folders'), orderBy('createdAt', 'asc'), limit(100))
      );
      folders.push(
        ...folderSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            bucketId: b.id,
            name: String(data.name || d.id),
            parentFolderId: String(data.parentFolderId || ''),
            ownerId: String(data.ownerId || ''),
            createdAt: timestampToIso(data.createdAt),
          };
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, folderPath);
    }
  }

  try {
    const filesSnap = await getDocs(
      query(collection(db, 'files'), orderBy('uploadedAt', 'desc'), limit(250))
    );
    files = filesSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || ''),
        format: data.format,
        mimeType: String(data.mimeType || 'application/octet-stream'),
        sizeBytes: Number(data.sizeBytes || 0),
        bucketId: String(data.bucketId || ''),
        folderId: String(data.folderId || ''),
        folderName: String(data.folderName || ''),
        storageProvider: data.storageProvider || 'indexeddb-fallback',
        storagePath: String(data.storagePath || ''),
        downloadUrl: String(data.downloadUrl || ''),
        ownerId: String(data.ownerId || ''),
        uploadedByName: String(data.uploadedByName || 'Administrator'),
        uploadedAt: timestampToIso(data.uploadedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'files');
  }

  try {
    const logsSnap = await getDocs(
      query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(50))
    );
    activityLogs = logsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        action: data.action as ActivityAction,
        targetName: String(data.targetName || ''),
        bucketId: String(data.bucketId || ''),
        detail: String(data.detail || ''),
        actorId: String(data.actorId || ''),
        actorName: String(data.actorName || 'Administrator'),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }

  return { buckets, folders, files, activityLogs };
}

export function subscribeCloudSnapshot(callbacks: {
  onBuckets: (buckets: BucketRecord[]) => void;
  onFolders: (folders: FolderRecord[]) => void;
  onFiles: (files: FileRecord[]) => void;
  onActivityLogs: (logs: ActivityLogRecord[]) => void;
  onError?: (err: unknown) => void;
}): Unsubscribe {
  if (!db) return () => {};
  const firestore = db;

  const folderMap = new Map<string, FolderRecord[]>();
  const folderUnsubs = new Map<string, Unsubscribe>();

  const emitFolders = () => {
    const merged: FolderRecord[] = [];
    folderMap.forEach((items) => merged.push(...items));
    callbacks.onFolders(merged);
  };

  const unsubBuckets = onSnapshot(
    query(collection(firestore, 'buckets'), orderBy('createdAt', 'asc'), limit(100)),
    (snap) => {
      const nextBuckets: BucketRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || d.id),
          description: String(data.description || ''),
          ownerId: String(data.ownerId || ''),
          isDefault: Boolean(data.isDefault),
          quotaBytes: Number(data.quotaBytes || 5 * 1024 * 1024 * 1024),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      });
      callbacks.onBuckets(nextBuckets);

      const activeIds = new Set(nextBuckets.map((b) => b.id));
      for (const [bId, unsub] of folderUnsubs.entries()) {
        if (!activeIds.has(bId)) {
          unsub();
          folderUnsubs.delete(bId);
          folderMap.delete(bId);
        }
      }

      for (const b of nextBuckets) {
        if (!folderUnsubs.has(b.id)) {
          const fUnsub = onSnapshot(
            query(
              collection(firestore, 'buckets', b.id, 'folders'),
              orderBy('createdAt', 'asc'),
              limit(100)
            ),
            (fSnap) => {
              const items: FolderRecord[] = fSnap.docs.map((fd) => {
                const fData = fd.data();
                return {
                  id: fd.id,
                  bucketId: b.id,
                  name: String(fData.name || fd.id),
                  parentFolderId: String(fData.parentFolderId || ''),
                  ownerId: String(fData.ownerId || ''),
                  createdAt: timestampToIso(fData.createdAt),
                };
              });
              folderMap.set(b.id, items);
              emitFolders();
            },
            (err) => callbacks.onError?.(err)
          );
          folderUnsubs.set(b.id, fUnsub);
        }
      }

      if (nextBuckets.length === 0) {
        emitFolders();
      }
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubFiles = onSnapshot(
    query(collection(firestore, 'files'), orderBy('uploadedAt', 'desc'), limit(250)),
    (snap) => {
      const nextFiles: FileRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          format: data.format,
          mimeType: String(data.mimeType || 'application/octet-stream'),
          sizeBytes: Number(data.sizeBytes || 0),
          bucketId: String(data.bucketId || ''),
          folderId: String(data.folderId || ''),
          folderName: String(data.folderName || ''),
          storageProvider: data.storageProvider || 'indexeddb-fallback',
          storagePath: String(data.storagePath || ''),
          downloadUrl: String(data.downloadUrl || ''),
          ownerId: String(data.ownerId || ''),
          uploadedByName: String(data.uploadedByName || 'Administrator'),
          uploadedAt: timestampToIso(data.uploadedAt),
        };
      });
      callbacks.onFiles(nextFiles);
    },
    (err) => callbacks.onError?.(err)
  );

  const unsubLogs = onSnapshot(
    query(collection(firestore, 'activityLogs'), orderBy('createdAt', 'desc'), limit(50)),
    (snap) => {
      const nextLogs: ActivityLogRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          action: data.action as ActivityAction,
          targetName: String(data.targetName || ''),
          bucketId: String(data.bucketId || ''),
          detail: String(data.detail || ''),
          actorId: String(data.actorId || ''),
          actorName: String(data.actorName || 'Administrator'),
          createdAt: timestampToIso(data.createdAt),
        };
      });
      callbacks.onActivityLogs(nextLogs);
    },
    (err) => callbacks.onError?.(err)
  );

  return () => {
    unsubBuckets();
    unsubFiles();
    unsubLogs();
    for (const unsub of folderUnsubs.values()) {
      unsub();
    }
    folderUnsubs.clear();
  };
}

export async function seedCloudDefaults(user: User): Promise<void> {
  if (!db) throw new Error('Firestore belum siap.');
  const ownerName = (user.displayName || 'Administrator Kampus').slice(0, 100);
  const dataset = await generateDefaultDataset(user.uid, ownerName, true);

  // Check existing buckets so repeated/partial seeds don't overwrite immutable fields
  const existingBucketIds = new Set<string>();
  const existingFolderKeys = new Set<string>();
  const existingFileIds = new Set<string>();
  let alreadyMarkedSeeded = false;

  try {
    const existingBucketsSnap = await getDocs(collection(db, 'buckets'));
    existingBucketsSnap.forEach((d) => existingBucketIds.add(d.id));

    for (const bId of existingBucketIds) {
      const fSnap = await getDocs(collection(db, 'buckets', bId, 'folders'));
      fSnap.forEach((d) => existingFolderKeys.add(`${bId}/${d.id}`));
    }

    const existingFilesSnap = await getDocs(collection(db, 'files'));
    existingFilesSnap.forEach((d) => existingFileIds.add(d.id));

    const seedSnap = await getDoc(doc(db, 'system', 'seedStatus'));
    alreadyMarkedSeeded = seedSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'seed-precheck');
  }

  // Stage 1: Commit missing default buckets first
  const missingBuckets = dataset.buckets.filter((b) => !existingBucketIds.has(b.id));
  if (missingBuckets.length > 0) {
    try {
      const bucketBatch = writeBatch(db);
      for (const b of missingBuckets) {
        bucketBatch.set(doc(db, 'buckets', b.id), {
          id: b.id,
          name: b.name,
          description: b.description,
          ownerId: user.uid,
          isDefault: b.isDefault,
          quotaBytes: b.quotaBytes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await bucketBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-seed-buckets');
    }
  }

  // Stage 2: Commit missing folders in chunks of 10
  const missingFolders = dataset.folders.filter(
    (f) => !existingFolderKeys.has(`${f.bucketId}/${f.id}`)
  );
  for (let i = 0; i < missingFolders.length; i += 10) {
    const chunk = missingFolders.slice(i, i + 10);
    try {
      const folderBatch = writeBatch(db);
      for (const f of chunk) {
        folderBatch.set(doc(db, 'buckets', f.bucketId, 'folders', f.id), {
          id: f.id,
          bucketId: f.bucketId,
          name: f.name,
          parentFolderId: f.parentFolderId,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      await folderBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-seed-folders');
    }
  }

  // Stage 3: Commit missing files in chunks of 8
  const missingFiles = dataset.files.filter((file) => !existingFileIds.has(file.id));
  for (let i = 0; i < missingFiles.length; i += 8) {
    const chunk = missingFiles.slice(i, i + 8);
    try {
      const fileBatch = writeBatch(db);
      for (const file of chunk) {
        fileBatch.set(doc(db, 'files', file.id), {
          id: file.id,
          name: file.name,
          format: file.format,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          bucketId: file.bucketId,
          folderId: file.folderId,
          folderName: file.folderName,
          storageProvider: 'indexeddb-fallback',
          storagePath: file.storagePath,
          downloadUrl: '',
          ownerId: user.uid,
          uploadedByName: ownerName,
          uploadedAt: serverTimestamp(),
        });
      }
      await fileBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch-seed-files');
    }
  }

  // Stage 4: Commit activity log and sentinel status if not already set
  try {
    const metaBatch = writeBatch(db);
    const logId = makeId('log');
    metaBatch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      action: 'SEED_CLOUD',
      targetName: '5 Bucket Akademik Default',
      bucketId: 'bucket-akademik',
      detail: 'Inisialisasi 5 bucket, 19 folder, dan 17 file demonstrasi ke Cloud Firestore.',
      actorId: user.uid,
      actorName: ownerName,
      createdAt: serverTimestamp(),
    });

    if (!alreadyMarkedSeeded) {
      metaBatch.set(doc(db, 'system', 'seedStatus'), {
        seeded: true,
        seededBy: user.uid,
        seededAt: serverTimestamp(),
      });
    }
    await metaBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch-seed-status');
  }
}

export async function createCloudBucket(
  user: User,
  bucketSlug: string,
  description: string,
  quotaBytes: number
): Promise<void> {
  if (!db) throw new Error('Firestore belum siap.');
  const path = `buckets/${bucketSlug}`;
  try {
    await setDoc(doc(db, 'buckets', bucketSlug), {
      id: bucketSlug,
      name: bucketSlug,
      description,
      ownerId: user.uid,
      isDefault: false,
      quotaBytes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createCloudFolder(
  user: User,
  bucketId: string,
  folderName: string,
  parentFolderId = ''
): Promise<FolderRecord> {
  if (!db) throw new Error('Firestore belum siap.');
  const folderId = makeId('fld');
  const path = `buckets/${bucketId}/folders/${folderId}`;
  try {
    await setDoc(doc(db, 'buckets', bucketId, 'folders', folderId), {
      id: folderId,
      bucketId,
      name: folderName,
      parentFolderId,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    return {
      id: folderId,
      bucketId,
      name: folderName,
      parentFolderId,
      ownerId: user.uid,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function uploadFileBinaryAndMetadata(options: {
  mode: 'local' | 'cloud';
  user: User | null;
  file: File;
  bucketId: string;
  folder: FolderRecord;
  onProgress: (pct: number) => void;
}): Promise<FileRecord> {
  const { mode, user, file, bucketId, folder, onProgress } = options;
  const validation = validateUploadFile(file);
  if (!validation.valid || !validation.format) {
    throw new Error(validation.error || 'File tidak valid.');
  }

  const format = validation.format;
  const mimeType = file.type || getMimeType(format);
  const fileId = makeId('file');
  const storagePath = `${bucketId}/${folder.name}/${Date.now()}_${file.name}`;

  // Always persist binary locally in IndexedDB so instant preview & offline download work
  await saveFileBlob(storagePath, file);

  if (mode === 'local') {
    onProgress(35);
    await new Promise((r) => setTimeout(r, 120));
    onProgress(80);
    await new Promise((r) => setTimeout(r, 100));
    onProgress(100);

    return {
      id: fileId,
      name: file.name,
      format,
      mimeType,
      sizeBytes: file.size,
      bucketId,
      folderId: folder.id,
      folderName: folder.name,
      storageProvider: 'local-demo',
      storagePath,
      downloadUrl: '',
      ownerId: 'local-admin',
      uploadedByName: 'Administrator Kampus',
      uploadedAt: new Date().toISOString(),
    };
  }

  if (!db || !user) {
    throw new Error('Autentikasi administrator diperlukan untuk mode Cloud.');
  }

  let storageProvider: 'firebase-storage' | 'firestore-chunks' | 'indexeddb-fallback' =
    'indexeddb-fallback';
  let downloadUrl = '';

  // Attempt Firebase Storage upload first
  if (storage) {
    try {
      const storageRef = ref(storage, `educloud/${storagePath}`);
      downloadUrl = await new Promise<string>((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, file, { contentType: mimeType });
        const timeout = setTimeout(() => {
          task.cancel();
          reject(new Error('storage-timeout'));
        }, 4500);

        task.on(
          'state_changed',
          (snap) => {
            const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 80);
            onProgress(Math.max(10, pct));
          },
          (err) => {
            clearTimeout(timeout);
            reject(err);
          },
          async () => {
            clearTimeout(timeout);
            try {
              const url = await getDownloadURL(task.snapshot.ref);
              resolve(url);
            } catch (urlErr) {
              reject(urlErr);
            }
          }
        );
      });
      storageProvider = 'firebase-storage';
    } catch {
      downloadUrl = '';
      onProgress(55);
    }
  } else {
    onProgress(55);
  }

  // Cross-device cloud fallback: store binary chunks in Firestore so mobile & other browsers can view & download
  if (storageProvider !== 'firebase-storage') {
    try {
      const savedInFirestore = await saveCloudFileChunks(user, fileId, file, mimeType);
      storageProvider = savedInFirestore ? 'firestore-chunks' : 'indexeddb-fallback';
    } catch {
      storageProvider = 'indexeddb-fallback';
    }
    onProgress(85);
  }

  const ownerName = user.displayName || 'Administrator Kampus';
  const fileDocPath = `files/${fileId}`;

  try {
    await setDoc(doc(db, 'files', fileId), {
      id: fileId,
      name: file.name,
      format,
      mimeType,
      sizeBytes: file.size,
      bucketId,
      folderId: folder.id,
      folderName: folder.name,
      storageProvider,
      storagePath,
      downloadUrl,
      ownerId: user.uid,
      uploadedByName: ownerName,
      uploadedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, fileDocPath);
  }

  onProgress(100);

  return {
    id: fileId,
    name: file.name,
    format,
    mimeType,
    sizeBytes: file.size,
    bucketId,
    folderId: folder.id,
    folderName: folder.name,
    storageProvider,
    storagePath,
    downloadUrl,
    ownerId: user.uid,
    uploadedByName: ownerName,
    uploadedAt: new Date().toISOString(),
  };
}

export async function deleteCloudFile(file: FileRecord): Promise<void> {
  if (!db) throw new Error('Firestore belum siap.');
  const path = `files/${file.id}`;
  try {
    await deleteDoc(doc(db, 'files', file.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  await deleteFileBlob(file.storagePath);

  if (file.storageProvider === 'firestore-chunks') {
    try {
      const chunksSnap = await getDocs(collection(db, 'fileContents', file.id, 'chunks'));
      for (const ch of chunksSnap.docs) {
        await deleteDoc(doc(db, 'fileContents', file.id, 'chunks', ch.id));
      }
      await deleteDoc(doc(db, 'fileContents', file.id));
    } catch {
      // Ignore cleanup errors on missing content docs
    }
  }

  if (file.storageProvider === 'firebase-storage' && storage) {
    try {
      await deleteObject(ref(storage, `educloud/${file.storagePath}`));
    } catch {
      // Ignore missing object cleanup errors
    }
  }
}

export async function deleteCloudBucketCascade(
  bucketId: string,
  bucketFolders: FolderRecord[],
  bucketFiles: FileRecord[]
): Promise<void> {
  if (!db) throw new Error('Firestore belum siap.');

  for (const file of bucketFiles) {
    await deleteCloudFile(file);
  }

  for (const folder of bucketFolders) {
    const fPath = `buckets/${bucketId}/folders/${folder.id}`;
    try {
      await deleteDoc(doc(db, 'buckets', bucketId, 'folders', folder.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, fPath);
    }
  }

  const bPath = `buckets/${bucketId}`;
  try {
    await deleteDoc(doc(db, 'buckets', bucketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, bPath);
  }
}

export async function deleteCloudFolderCascade(
  bucketId: string,
  targetFolders: FolderRecord[],
  targetFiles: FileRecord[]
): Promise<void> {
  if (!db) throw new Error('Firestore belum siap.');

  for (const file of targetFiles) {
    await deleteCloudFile(file);
  }

  for (const folder of targetFolders) {
    const fPath = `buckets/${bucketId}/folders/${folder.id}`;
    try {
      await deleteDoc(doc(db, 'buckets', bucketId, 'folders', folder.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, fPath);
    }
  }
}

export async function logCloudActivity(
  user: User,
  action: ActivityAction,
  targetName: string,
  bucketId: string,
  detail: string
): Promise<void> {
  if (!db) return;
  const logId = makeId('log');
  const actorName = user.displayName || 'Administrator Kampus';
  try {
    await setDoc(doc(db, 'activityLogs', logId), {
      id: logId,
      action,
      targetName,
      bucketId,
      detail,
      actorId: user.uid,
      actorName,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${logId}`);
  }
}

export async function resolveFileBlob(file: FileRecord): Promise<Blob | null> {
  const localBlob = await getFileBlob(file.storagePath);
  if (localBlob) return localBlob;

  if (file.downloadUrl) {
    try {
      const resp = await fetch(file.downloadUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        await saveFileBlob(file.storagePath, blob);
        return blob;
      }
    } catch {
      // Fall through to Firestore chunk store or demo generator
    }
  }

  const cloudChunkBlob = await loadCloudFileChunks(file.id, file.mimeType);
  if (cloudChunkBlob) {
    await saveFileBlob(file.storagePath, cloudChunkBlob);
    return cloudChunkBlob;
  }

  // Fallback for initial demo files accessed from another browser in Cloud Mode
  const demoBlob = await generateDemoBlobForSpec(file.name);
  if (demoBlob) {
    await saveFileBlob(file.storagePath, demoBlob);
    return demoBlob;
  }

  return null;
}

export async function ensureCloudAdminRecord(user: User): Promise<boolean> {
  if (!db) return false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) return true;
    // Check if bootstrap admin email
    if (user.email === 'dimasajja983@gmail.com' && user.emailVerified) {
      await setDoc(doc(db, 'admins', user.uid), {
        uid: user.uid,
        role: 'admin',
        displayName: user.displayName || 'Administrator Utama',
        createdAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch {
    return user.email === 'dimasajja983@gmail.com' && user.emailVerified;
  }
}

export async function queryCloudFilesByPrefix(searchTerm: string): Promise<FileRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'files'), where('bucketId', '!=', ''), limit(250))
    );
    const term = searchTerm.trim().toLowerCase();
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          format: data.format,
          mimeType: String(data.mimeType || 'application/octet-stream'),
          sizeBytes: Number(data.sizeBytes || 0),
          bucketId: String(data.bucketId || ''),
          folderId: String(data.folderId || ''),
          folderName: String(data.folderName || ''),
          storageProvider: data.storageProvider || 'indexeddb-fallback',
          storagePath: String(data.storagePath || ''),
          downloadUrl: String(data.downloadUrl || ''),
          ownerId: String(data.ownerId || ''),
          uploadedByName: String(data.uploadedByName || 'Administrator'),
          uploadedAt: timestampToIso(data.uploadedAt),
        } as FileRecord;
      })
      .filter((f) => !term || f.name.toLowerCase().includes(term));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'files');
  }
}
