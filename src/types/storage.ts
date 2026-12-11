export type FileFormat = 'PDF' | 'DOCX' | 'XLSX' | 'JPG' | 'PNG';

export type StorageMode = 'local' | 'cloud';

export type SortField = 'name' | 'sizeBytes' | 'uploadedAt';
export type SortDirection = 'asc' | 'desc';

export type ActivityAction =
  | 'CREATE_BUCKET'
  | 'DELETE_BUCKET'
  | 'CREATE_FOLDER'
  | 'DELETE_FOLDER'
  | 'UPLOAD_FILE'
  | 'DELETE_FILE'
  | 'DOWNLOAD_FILE'
  | 'SEED_CLOUD';

export interface BucketRecord {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  isDefault: boolean;
  quotaBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface FolderRecord {
  id: string;
  bucketId: string;
  name: string;
  parentFolderId: string;
  ownerId: string;
  createdAt: string;
}

export interface FileRecord {
  id: string;
  name: string;
  format: FileFormat;
  mimeType: string;
  sizeBytes: number;
  bucketId: string;
  folderId: string;
  folderName: string;
  storageProvider: 'firebase-storage' | 'firestore-chunks' | 'indexeddb-fallback' | 'local-demo';
  storagePath: string;
  downloadUrl: string;
  ownerId: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface ActivityLogRecord {
  id: string;
  action: ActivityAction;
  targetName: string;
  bucketId: string;
  detail: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

export interface UploadProgressItem {
  id: string;
  fileName: string;
  format: FileFormat;
  sizeBytes: number;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
  errorMessage?: string;
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message: string;
}

export type ActiveView =
  | { page: 'dashboard' }
  | { page: 'buckets' }
  | { page: 'bucket-detail'; bucketId: string; folderId?: string }
  | { page: 'search' }
  | { page: 'settings' };
