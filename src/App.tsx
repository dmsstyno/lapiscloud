import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertTriangle, Cloud, Copy, Database, ExternalLink, X } from 'lucide-react';
import { BucketDetailView } from './components/BucketDetailView';
import { BucketsListView } from './components/BucketsListView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  ConfirmDeleteModal,
  CreateBucketModal,
  CreateFolderModal,
  FilePreviewModal,
} from './components/Modals';
import { SearchView } from './components/SearchView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopHeader } from './components/TopHeader';
import { UserPortalView } from './components/UserPortalView';
import { UserTopNav } from './components/UserTopNav';
import {
  auth,
  firebaseConfigInfo,
  googleProvider,
  isFirebaseConfigured,
  testFirestoreConnection,
} from './lib/firebase';
import { validateUploadFile } from './lib/fileGenerators';
import { deleteFileBlob } from './lib/indexedDb';
import {
  checkCloudSeedStatus,
  createCloudBucket,
  createCloudFolder,
  deleteCloudBucketCascade,
  deleteCloudFile,
  deleteCloudFolderCascade,
  ensureCloudAdminRecord,
  loadCloudState,
  loadLocalState,
  logCloudActivity,
  resetLocalDemoState,
  resolveFileBlob,
  saveLocalState,
  seedCloudDefaults,
  subscribeCloudSnapshot,
  uploadFileBinaryAndMetadata,
} from './services/storageService';
import type {
  ActiveView,
  ActivityAction,
  ActivityLogRecord,
  BucketRecord,
  FileRecord,
  FolderRecord,
  StorageMode,
  ToastNotification,
  UploadProgressItem,
} from './types/storage';

function AppShell() {
  const [storageMode, setStorageMode] = useState<StorageMode>(
    isFirebaseConfigured ? 'cloud' : 'local'
  );
  const [user, setUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [previewUserPortal, setPreviewUserPortal] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState(false);

  const [buckets, setBuckets] = useState<BucketRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>({ page: 'dashboard' });
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Modals & Interactive States
  const [isCreateBucketOpen, setIsCreateBucketOpen] = useState(false);
  const [createFolderContext, setCreateFolderContext] = useState<{
    bucket: BucketRecord;
    parentFolderId: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'file'; file: FileRecord }
    | { type: 'folder'; folder: FolderRecord; subfolderCount: number; fileCount: number }
    | { type: 'bucket'; bucket: BucketRecord; folderCount: number; fileCount: number }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileRecord | null>(null);
  const [uploadQueue, setUploadQueue] = useState<UploadProgressItem[]>([]);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);

  const pushToast = useCallback(
    (type: ToastNotification['type'], title: string, message: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const isAdminWorkspace = isCloudAdmin && !previewUserPortal;
  const canMutate = isAdminWorkspace && (storageMode === 'local' || isCloudAdmin);

  // Boot: always connect to Cloud Firestore when Firebase is configured (never fall back to editable local sandbox for public visitors)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (isFirebaseConfigured) {
          void testFirestoreConnection();
          setStorageMode('cloud');
          try {
            const [seeded, cloudData] = await Promise.all([
              checkCloudSeedStatus(),
              loadCloudState(),
            ]);
            if (active) {
              setCloudSeeded(seeded);
              setBuckets(cloudData.buckets);
              setFolders(cloudData.folders);
              setFiles(cloudData.files);
              setActivityLogs(cloudData.activityLogs);
            }
          } catch {
            // Keep Cloud Mode active even if initial read fails or is empty; never silently unlock local write mode
          }
          return;
        }

        const localData = await loadLocalState();
        if (active) {
          setStorageMode('local');
          setBuckets(localData.buckets);
          setFolders(localData.folders);
          setFiles(localData.files);
          setActivityLogs(localData.activityLogs);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Real-time listener when Cloud Mode is active (syncs admin updates live to all viewers)
  useEffect(() => {
    if (storageMode !== 'cloud' || !isFirebaseConfigured) return;
    const unsubscribe = subscribeCloudSnapshot({
      onBuckets: setBuckets,
      onFolders: setFolders,
      onFiles: setFiles,
      onActivityLogs: setActivityLogs,
    });
    return unsubscribe;
  }, [storageMode]);

  // Listen to Firebase Auth state
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const adminOk = await ensureCloudAdminRecord(nextUser);
        setIsCloudAdmin(adminOk);
        if (adminOk) {
          setStorageMode('cloud');
        }
      } else {
        setIsCloudAdmin(false);
      }
    });
    return unsubscribe;
  }, []);

  const refreshCloudSnapshot = useCallback(async () => {
    setIsBusy(true);
    try {
      const [seeded, snapshot] = await Promise.all([
        checkCloudSeedStatus(),
        loadCloudState(),
      ]);
      setCloudSeeded(seeded);
      setBuckets(snapshot.buckets);
      setFolders(snapshot.folders);
      setFiles(snapshot.files);
      setActivityLogs(snapshot.activityLogs);
    } catch (err) {
      pushToast(
        'error',
        'Gagal Memuat Cloud Firestore',
        err instanceof Error ? err.message : 'Periksa koneksi dan konfigurasi Firebase.'
      );
    } finally {
      setIsBusy(false);
    }
  }, [pushToast]);

  const handleSignIn = async () => {
    if (!auth) {
      pushToast('error', 'Firebase Belum Dikonfigurasi', 'Gunakan Mode Demonstrasi Lokal atau lengkapi konfigurasi .env.');
      return;
    }
    setUnauthorizedDomain(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const adminOk = await ensureCloudAdminRecord(result.user);
      setIsCloudAdmin(adminOk);
      if (!adminOk) {
        pushToast(
          'error',
          'Akses Dibatasi',
          'Akun ini bukan Administrator Cloud. Anda tetap dapat melihat Cloud secara baca-saja atau mencoba Mode Lokal.'
        );
        return;
      }
      setStorageMode('cloud');
      await refreshCloudSnapshot();
      pushToast('success', 'Masuk Berhasil', `Terhubung ke Cloud Firestore sebagai ${result.user.displayName || result.user.email}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Popup masuk dibatalkan atau diblokir.';
      if (msg.includes('auth/unauthorized-domain')) {
        const currentHost = window.location.hostname;
        setUnauthorizedDomain(currentHost);
        pushToast(
          'error',
          'Domain Belum Diizinkan di Firebase',
          `Tambahkan domain "${currentHost}" ke Authorized domains di Firebase Authentication.`
        );
      } else {
        pushToast('error', 'Autentikasi Gagal', msg);
      }
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    await signOut(auth);
    setIsCloudAdmin(false);
    setPreviewUserPortal(false);
    if (isFirebaseConfigured) {
      setStorageMode('cloud');
      await refreshCloudSnapshot();
      pushToast('info', 'Keluar dari Admin', 'Aplikasi kembali ke Portal Pengguna (Baca Saja).');
    } else {
      setStorageMode('local');
      const localData = await loadLocalState();
      setBuckets(localData.buckets);
      setFolders(localData.folders);
      setFiles(localData.files);
      setActivityLogs(localData.activityLogs);
      pushToast('info', 'Keluar dari Admin', 'Kembali ke Mode Simulasi Lokal.');
    }
  };

  const handleSwitchMode = async (mode: StorageMode) => {
    if (mode === 'local') {
      setStorageMode('local');
      const localData = await loadLocalState();
      setBuckets(localData.buckets);
      setFolders(localData.folders);
      setFiles(localData.files);
      setActivityLogs(localData.activityLogs);
      pushToast('info', 'Mode Lokal Aktif', 'Menggunakan penyimpanan browser (IndexedDB & localStorage).');
      return;
    }

    if (!isFirebaseConfigured) {
      pushToast('error', 'Firebase Belum Dikonfigurasi', 'Mode Cloud memerlukan konfigurasi Firebase.');
      return;
    }

    setStorageMode('cloud');
    await refreshCloudSnapshot();
    pushToast(
      'success',
      isCloudAdmin ? 'Mode Cloud Admin Aktif' : 'Mode Cloud Publik Aktif',
      isCloudAdmin
        ? 'Terhubung ke Cloud Firestore dengan akses penuh administrator.'
        : 'Menampilkan data Cloud Firestore secara real-time (mode baca saja).'
    );
  };

  const handleSeedCloud = async () => {
    if (!user || !isCloudAdmin) return;
    setIsBusy(true);
    try {
      await seedCloudDefaults(user);
      await refreshCloudSnapshot();
      pushToast('success', 'Inisialisasi Cloud Berhasil', '5 bucket wajib, 19 folder, dan 17 dokumen demo telah disinkronkan ke Cloud Firestore.');
    } catch (err) {
      pushToast('error', 'Inisialisasi Cloud Gagal', err instanceof Error ? err.message : 'Gagal menulis batch.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetLocal = async () => {
    setIsBusy(true);
    try {
      const fresh = await resetLocalDemoState();
      if (storageMode === 'local') {
        setBuckets(fresh.buckets);
        setFolders(fresh.folders);
        setFiles(fresh.files);
        setActivityLogs(fresh.activityLogs);
      }
      setActiveView({ page: 'dashboard' });
      pushToast('success', 'Data Demo Lokal Direset', '5 bucket wajib beserta folder dan file demo telah dipulihkan.');
    } finally {
      setIsBusy(false);
    }
  };

  const recordLocalActivity = (
    action: ActivityAction,
    targetName: string,
    bucketId: string,
    detail: string,
    nextBuckets: BucketRecord[],
    nextFolders: FolderRecord[],
    nextFiles: FileRecord[]
  ) => {
    const newLog: ActivityLogRecord = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      targetName,
      bucketId,
      detail,
      actorId: 'local-admin',
      actorName: 'Administrator Kampus',
      createdAt: new Date().toISOString(),
    };
    const nextLogs = [newLog, ...activityLogs].slice(0, 50);
    setActivityLogs(nextLogs);
    saveLocalState({
      buckets: nextBuckets,
      folders: nextFolders,
      files: nextFiles,
      activityLogs: nextLogs,
    });
  };

  // Create Bucket
  const handleCreateBucket = async (slug: string, description: string, quotaGb: number) => {
    if (!canMutate) {
      throw new Error('Hanya administrator terverifikasi yang dapat membuat bucket.');
    }
    const quotaBytes = quotaGb * 1024 * 1024 * 1024;
    if (storageMode === 'cloud') {
      if (!user) throw new Error('Masuk sebagai administrator terlebih dahulu.');
      await createCloudBucket(user, slug, description, quotaBytes);
      await createCloudFolder(user, slug, 'Dokumen_Umum', '');
      await logCloudActivity(user, 'CREATE_BUCKET', slug, slug, `Membuat bucket baru (${quotaGb} GB) beserta folder awal Dokumen_Umum.`);
      await refreshCloudSnapshot();
    } else {
      const now = new Date().toISOString();
      const newBucket: BucketRecord = {
        id: slug,
        name: slug,
        description,
        ownerId: 'local-admin',
        isDefault: false,
        quotaBytes,
        createdAt: now,
        updatedAt: now,
      };
      const defaultFolder: FolderRecord = {
        id: `fld-${Date.now()}`,
        bucketId: slug,
        name: 'Dokumen_Umum',
        parentFolderId: '',
        ownerId: 'local-admin',
        createdAt: now,
      };
      const nextBuckets = [...buckets, newBucket];
      const nextFolders = [...folders, defaultFolder];
      setBuckets(nextBuckets);
      setFolders(nextFolders);
      recordLocalActivity(
        'CREATE_BUCKET',
        slug,
        slug,
        `Membuat bucket baru beserta folder awal Dokumen_Umum.`,
        nextBuckets,
        nextFolders,
        files
      );
    }

    pushToast('success', 'Bucket Dibuat', `Bucket "${slug}" siap digunakan.`);
    setActiveView({ page: 'bucket-detail', bucketId: slug });
  };

  // Create Folder
  const handleCreateFolder = async (folderName: string) => {
    if (!createFolderContext) return;
    if (!canMutate) {
      throw new Error('Hanya administrator terverifikasi yang dapat membuat folder.');
    }
    const { bucket, parentFolderId } = createFolderContext;

    if (storageMode === 'cloud') {
      if (!user) throw new Error('Masuk sebagai administrator terlebih dahulu.');
      const created = await createCloudFolder(user, bucket.id, folderName, parentFolderId);
      await logCloudActivity(
        user,
        'CREATE_FOLDER',
        folderName,
        bucket.id,
        `Membuat folder "${folderName}" di ${bucket.name}.`
      );
      await refreshCloudSnapshot();
      setActiveView({ page: 'bucket-detail', bucketId: bucket.id, folderId: created.id });
    } else {
      const created: FolderRecord = {
        id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        bucketId: bucket.id,
        name: folderName,
        parentFolderId,
        ownerId: 'local-admin',
        createdAt: new Date().toISOString(),
      };
      const nextFolders = [...folders, created];
      setFolders(nextFolders);
      recordLocalActivity(
        'CREATE_FOLDER',
        folderName,
        bucket.id,
        `Membuat folder "${folderName}" di ${bucket.name}.`,
        buckets,
        nextFolders,
        files
      );
      setActiveView({ page: 'bucket-detail', bucketId: bucket.id, folderId: created.id });
    }

    pushToast('success', 'Folder Dibuat', `Folder "${folderName}" berhasil ditambahkan ke ${bucket.name}.`);
  };

  // Upload Files
  const handleUploadFiles = async (incomingFiles: File[], targetFolder: FolderRecord) => {
    if (!canMutate) {
      pushToast('error', 'Akses Dibatasi', 'Hanya administrator terverifikasi yang dapat mengunggah file.');
      return;
    }
    let workingFiles = [...files];
    let workingLogs = [...activityLogs];

    for (const rawFile of incomingFiles) {
      const validation = validateUploadFile(rawFile);
      const queueId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (!validation.valid || !validation.format) {
        pushToast('error', 'Format / Ukuran Ditolak', validation.error || 'File tidak valid.');
        setUploadQueue((prev) => [
          ...prev,
          {
            id: queueId,
            fileName: rawFile.name,
            format: 'PDF',
            sizeBytes: rawFile.size,
            progress: 100,
            status: 'error',
            errorMessage: validation.error,
          },
        ]);
        continue;
      }

      setUploadQueue((prev) => [
        ...prev,
        {
          id: queueId,
          fileName: rawFile.name,
          format: validation.format!,
          sizeBytes: rawFile.size,
          progress: 10,
          status: 'uploading',
        },
      ]);

      try {
        const uploaded = await uploadFileBinaryAndMetadata({
          mode: storageMode,
          user,
          file: rawFile,
          bucketId: targetFolder.bucketId,
          folder: targetFolder,
          onProgress: (pct) => {
            setUploadQueue((prev) =>
              prev.map((item) =>
                item.id === queueId ? { ...item, progress: pct } : item
              )
            );
          },
        });

        setUploadQueue((prev) =>
          prev.map((item) =>
            item.id === queueId ? { ...item, progress: 100, status: 'completed' } : item
          )
        );

        if (storageMode === 'cloud' && user) {
          await logCloudActivity(
            user,
            'UPLOAD_FILE',
            uploaded.name,
            targetFolder.bucketId,
            `Mengunggah ${uploaded.format} ke folder ${targetFolder.name}.`
          );
        } else {
          workingFiles = [uploaded, ...workingFiles];
          const log: ActivityLogRecord = {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            action: 'UPLOAD_FILE',
            targetName: uploaded.name,
            bucketId: targetFolder.bucketId,
            detail: `Mengunggah ${uploaded.format} ke folder ${targetFolder.name}.`,
            actorId: 'local-admin',
            actorName: 'Administrator Kampus',
            createdAt: new Date().toISOString(),
          };
          workingLogs = [log, ...workingLogs].slice(0, 50);
          setFiles(workingFiles);
          setActivityLogs(workingLogs);
          saveLocalState({
            buckets,
            folders,
            files: workingFiles,
            activityLogs: workingLogs,
          });
        }

        pushToast(
          'success',
          'Upload Berhasil',
          `"${uploaded.name}" tersimpan di ${targetFolder.bucketId}/${targetFolder.name}.`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengunggah file.';
        setUploadQueue((prev) =>
          prev.map((item) =>
            item.id === queueId ? { ...item, status: 'error', errorMessage: msg } : item
          )
        );
        pushToast('error', 'Upload Gagal', msg);
      }
    }

    if (storageMode === 'cloud') {
      await refreshCloudSnapshot();
    }

    setTimeout(() => {
      setUploadQueue((prev) => prev.filter((item) => item.status === 'uploading'));
    }, 3500);
  };

  // Download File
  const handleDownloadFile = async (file: FileRecord) => {
    try {
      const blob = await resolveFileBlob(file);
      if (!blob) {
        pushToast('error', 'Berkas Tidak Ditemukan', 'Data biner file tidak tersedia di penyimpanan.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      if (storageMode === 'cloud') {
        if (user && isCloudAdmin) {
          await logCloudActivity(
            user,
            'DOWNLOAD_FILE',
            file.name,
            file.bucketId,
            `Mengunduh dokumen dari ${file.bucketId}/${file.folderName}.`
          );
        }
      } else {
        recordLocalActivity(
          'DOWNLOAD_FILE',
          file.name,
          file.bucketId,
          `Mengunduh dokumen dari ${file.bucketId}/${file.folderName}.`,
          buckets,
          folders,
          files
        );
      }
      pushToast('success', 'Mengunduh File', `File "${file.name}" sedang diunduh.`);
    } catch (err) {
      pushToast('error', 'Gagal Mengunduh', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  };

  // Confirm Delete File, Folder, or Bucket
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!canMutate) {
      pushToast('error', 'Akses Dibatasi', 'Hanya administrator terverifikasi yang dapat menghapus data.');
      setDeleteTarget(null);
      return;
    }
    setIsDeleting(true);

    try {
      if (deleteTarget.type === 'file') {
        const targetFile = deleteTarget.file;
        if (storageMode === 'cloud') {
          await deleteCloudFile(targetFile);
          if (user) {
            await logCloudActivity(
              user,
              'DELETE_FILE',
              targetFile.name,
              targetFile.bucketId,
              `Menghapus file dari folder ${targetFile.folderName}.`
            );
          }
          await refreshCloudSnapshot();
        } else {
          await deleteFileBlob(targetFile.storagePath);
          const nextFiles = files.filter((f) => f.id !== targetFile.id);
          setFiles(nextFiles);
          recordLocalActivity(
            'DELETE_FILE',
            targetFile.name,
            targetFile.bucketId,
            `Menghapus file dari folder ${targetFile.folderName}.`,
            buckets,
            folders,
            nextFiles
          );
        }
        pushToast('success', 'File Dihapus', `"${targetFile.name}" telah dihapus permanen.`);
      } else if (deleteTarget.type === 'folder') {
        const targetFolder = deleteTarget.folder;
        const folderIdsToDelete = new Set<string>([targetFolder.id]);
        let added = true;
        while (added) {
          added = false;
          for (const candidate of folders) {
            if (
              candidate.bucketId === targetFolder.bucketId &&
              candidate.parentFolderId &&
              folderIdsToDelete.has(candidate.parentFolderId) &&
              !folderIdsToDelete.has(candidate.id)
            ) {
              folderIdsToDelete.add(candidate.id);
              added = true;
            }
          }
        }

        const fFolders = folders.filter(
          (f) => f.bucketId === targetFolder.bucketId && folderIdsToDelete.has(f.id)
        );
        const fFiles = files.filter(
          (f) => f.bucketId === targetFolder.bucketId && folderIdsToDelete.has(f.folderId)
        );

        if (storageMode === 'cloud') {
          await deleteCloudFolderCascade(targetFolder.bucketId, fFolders, fFiles);
          if (user) {
            await logCloudActivity(
              user,
              'DELETE_FOLDER',
              targetFolder.name,
              targetFolder.bucketId,
              `Menghapus folder "${targetFolder.name}" beserta ${Math.max(0, fFolders.length - 1)} subfolder dan ${fFiles.length} file.`
            );
          }
          await refreshCloudSnapshot();
        } else {
          for (const f of fFiles) {
            await deleteFileBlob(f.storagePath);
          }
          const nextFolders = folders.filter(
            (f) => !(f.bucketId === targetFolder.bucketId && folderIdsToDelete.has(f.id))
          );
          const nextFiles = files.filter(
            (f) => !(f.bucketId === targetFolder.bucketId && folderIdsToDelete.has(f.folderId))
          );
          setFolders(nextFolders);
          setFiles(nextFiles);
          recordLocalActivity(
            'DELETE_FOLDER',
            targetFolder.name,
            targetFolder.bucketId,
            `Menghapus folder "${targetFolder.name}" beserta ${Math.max(0, fFolders.length - 1)} subfolder dan ${fFiles.length} file.`,
            buckets,
            nextFolders,
            nextFiles
          );
        }

        if (
          activeView.page === 'bucket-detail' &&
          activeView.bucketId === targetFolder.bucketId &&
          activeView.folderId &&
          folderIdsToDelete.has(activeView.folderId)
        ) {
          setActiveView({
            page: 'bucket-detail',
            bucketId: targetFolder.bucketId,
            folderId: targetFolder.parentFolderId || undefined,
          });
        }
        pushToast('success', 'Folder Dihapus', `Folder "${targetFolder.name}" berhasil dihapus.`);
      } else {
        const targetBucket = deleteTarget.bucket;
        const bFolders = folders.filter((f) => f.bucketId === targetBucket.id);
        const bFiles = files.filter((f) => f.bucketId === targetBucket.id);

        if (storageMode === 'cloud') {
          await deleteCloudBucketCascade(targetBucket.id, bFolders, bFiles);
          if (user) {
            await logCloudActivity(
              user,
              'DELETE_BUCKET',
              targetBucket.name,
              targetBucket.id,
              `Menghapus bucket beserta ${bFolders.length} folder dan ${bFiles.length} file.`
            );
          }
          await refreshCloudSnapshot();
        } else {
          for (const f of bFiles) {
            await deleteFileBlob(f.storagePath);
          }
          const nextBuckets = buckets.filter((b) => b.id !== targetBucket.id);
          const nextFolders = folders.filter((f) => f.bucketId !== targetBucket.id);
          const nextFiles = files.filter((f) => f.bucketId !== targetBucket.id);
          setBuckets(nextBuckets);
          setFolders(nextFolders);
          setFiles(nextFiles);
          recordLocalActivity(
            'DELETE_BUCKET',
            targetBucket.name,
            targetBucket.id,
            `Menghapus bucket beserta ${bFolders.length} folder dan ${bFiles.length} file.`,
            nextBuckets,
            nextFolders,
            nextFiles
          );
        }

        if (
          activeView.page === 'bucket-detail' &&
          activeView.bucketId === targetBucket.id
        ) {
          setActiveView({ page: 'buckets' });
        }
        pushToast('success', 'Bucket Dihapus', `Bucket "${targetBucket.name}" berhasil dihapus.`);
      }
      setDeleteTarget(null);
    } catch (err) {
      pushToast('error', 'Penghapusan Gagal', err instanceof Error ? err.message : 'Gagal menghapus.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Top Header Breadcrumbs
  const breadcrumbs = useMemo(() => {
    const base: { label: string; onClick?: () => void }[] = [
      {
        label: 'LapisCloud Storage',
        onClick: () => setActiveView({ page: 'dashboard' }),
      },
    ];

    if (activeView.page === 'dashboard') {
      return [...base, { label: 'Dashboard' }];
    }
    if (activeView.page === 'buckets') {
      return [...base, { label: 'Semua Bucket' }];
    }
    if (activeView.page === 'search') {
      return [...base, { label: 'Pencarian Global' }];
    }
    if (activeView.page === 'settings') {
      return [...base, { label: 'Pengaturan' }];
    }
    if (activeView.page === 'bucket-detail') {
      const b = buckets.find((item) => item.id === activeView.bucketId);
      const crumbs = [
        ...base,
        { label: 'Semua Bucket', onClick: () => setActiveView({ page: 'buckets' }) },
        {
          label: b?.name || activeView.bucketId,
          onClick: () =>
            setActiveView({ page: 'bucket-detail', bucketId: activeView.bucketId }),
        },
      ];
      if (activeView.folderId) {
        const fld = folders.find((f) => f.id === activeView.folderId);
        if (fld) crumbs.push({ label: fld.name });
      }
      return crumbs;
    }
    return base;
  }, [activeView, buckets, folders]);

  const activeBucket =
    activeView.page === 'bucket-detail'
      ? buckets.find((b) => b.id === activeView.bucketId) || null
      : null;

  if (!isAdminWorkspace) {
    return (
      <div className="min-h-screen bg-[#FBF6EE] text-[#2A1810] flex flex-col overflow-x-clip">
        <UserTopNav
          activeView={activeView}
          isCloudAdmin={isCloudAdmin}
          onNavigate={(view) => {
            if (view.page !== 'search') setSearchInitialQuery('');
            setActiveView(view);
          }}
          onSignIn={handleSignIn}
          onReturnToAdmin={() => setPreviewUserPortal(false)}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto space-y-6">
          {previewUserPortal && isCloudAdmin && (
            <div className="bg-white border border-[#1D7A56]/40 rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#4D3426]">
                <strong className="text-[#2A1810]">Pratinjau Portal Pengguna (Baca Saja)</strong> · Ini adalah tampilan persis yang dilihat pengunjung umum. Fitur buat, unggah, dan hapus dinonaktifkan.
              </p>
              <button
                type="button"
                onClick={() => setPreviewUserPortal(false)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#24140D] hover:bg-[#3B2318] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Kembali ke Konsol Admin
              </button>
            </div>
          )}

          {user && !isCloudAdmin && (
            <div className="bg-white border border-[#E4D3BE] rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#4D3426]">
                Masuk sebagai <strong className="text-[#2A1810]">{user.email}</strong> (Akses Pengguna Baca Saja). Untuk mengelola bucket dan mengunggah file, gunakan akun Administrator.
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3.5 py-1.5 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Keluar Akun
              </button>
            </div>
          )}

          {unauthorizedDomain && (
            <div className="bg-white border border-[#C84B68]/50 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#C84B68] shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-semibold text-[#2A1810]">
                      Domain Belum Terdaftar di Firebase Authorized Domains
                    </h2>
                    <p className="text-xs text-[#6E5240] leading-relaxed">
                      Firebase menolak login Google karena hostname{' '}
                      <span className="font-mono-tabular font-semibold text-[#2A1810]">
                        {unauthorizedDomain}
                      </span>{' '}
                      belum didaftarkan. Buka{' '}
                      <span className="font-semibold text-[#2A1810]">
                        Firebase Console → Authentication → Settings → Authorized domains
                      </span>{' '}
                      lalu klik <span className="font-semibold text-[#2A1810]">Add domain</span>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUnauthorizedDomain(null)}
                  aria-label="Tutup peringatan domain"
                  className="text-[#8B6D59] hover:text-[#2A1810] p-1 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pl-8">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(unauthorizedDomain);
                      pushToast('success', 'Domain Disalin', `"${unauthorizedDomain}" siap ditempel di Firebase Console.`);
                    } catch {
                      pushToast('info', 'Salin Manual', `Salin domain: ${unauthorizedDomain}`);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Domain ({unauthorizedDomain})</span>
                </button>

                {firebaseConfigInfo.projectId && (
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfigInfo.projectId}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
                  >
                    <span>Buka Pengaturan Auth Firebase</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-3 py-1.5 text-xs font-medium text-[#1D7A56] hover:underline"
                >
                  Coba Masuk Lagi
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-32 bg-[#EFE2D1] border border-[#E4D3BE] rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : activeView.page === 'bucket-detail' && activeBucket ? (
            <BucketDetailView
              bucket={activeBucket}
              allFolders={folders}
              allFiles={files}
              activeFolderId={activeView.folderId}
              uploadQueue={[]}
              canMutate={false}
              onNavigate={(view) => setActiveView(view)}
              onOpenCreateFolder={() => {}}
              onUploadFiles={() => {}}
              onPreviewFile={(file) => setPreviewFile(file)}
              onDownloadFile={handleDownloadFile}
              onRequestDeleteFile={() => {}}
              onRequestDeleteFolder={() => {}}
              onRequestDeleteBucket={() => {}}
            />
          ) : activeView.page === 'search' ? (
            <SearchView
              buckets={buckets}
              files={files}
              initialQuery={searchInitialQuery}
              onNavigate={(view) => setActiveView(view)}
              onPreviewFile={(file) => setPreviewFile(file)}
              onDownloadFile={handleDownloadFile}
            />
          ) : (
            <UserPortalView
              mode={activeView.page === 'buckets' ? 'buckets' : 'home'}
              buckets={buckets}
              folders={folders}
              files={files}
              isCloudAdmin={isCloudAdmin}
              onNavigate={(view) => setActiveView(view)}
              onQuickSearch={(q) => {
                setSearchInitialQuery(q);
                setActiveView({ page: 'search' });
              }}
              onPreviewFile={(file) => setPreviewFile(file)}
              onDownloadFile={handleDownloadFile}
              onSignIn={handleSignIn}
              onReturnToAdmin={() => setPreviewUserPortal(false)}
            />
          )}
        </main>

        <FilePreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
          onDownload={handleDownloadFile}
        />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF6EE] text-[#2A1810] flex overflow-x-clip">
      <Sidebar
        activeView={activeView}
        buckets={buckets}
        storageMode={storageMode}
        user={user}
        isCloudAdmin={isCloudAdmin}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onNavigate={(view) => {
          if (view.page !== 'search') setSearchInitialQuery('');
          setActiveView(view);
        }}
        onPreviewUserPortal={() => {
          if (activeView.page === 'settings') {
            setActiveView({ page: 'dashboard' });
          }
          setPreviewUserPortal(true);
        }}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeader
          breadcrumbs={breadcrumbs}
          canMutate={canMutate}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onNavigate={(view) => setActiveView(view)}
          onOpenCreateBucket={() => setIsCreateBucketOpen(true)}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Unauthorized Domain Guidance Banner */}
          {unauthorizedDomain && (
            <div className="bg-white border border-[#C84B68]/50 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#C84B68] shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-semibold text-[#2A1810]">
                      Domain Belum Terdaftar di Firebase Authorized Domains
                    </h2>
                    <p className="text-xs text-[#6E5240] leading-relaxed">
                      Firebase menolak login Google karena hostname{' '}
                      <span className="font-mono-tabular font-semibold text-[#2A1810]">
                        {unauthorizedDomain}
                      </span>{' '}
                      belum didaftarkan. Buka{' '}
                      <span className="font-semibold text-[#2A1810]">
                        Firebase Console → Authentication → Settings → Authorized domains
                      </span>{' '}
                      lalu klik <span className="font-semibold text-[#2A1810]">Add domain</span>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUnauthorizedDomain(null)}
                  aria-label="Tutup peringatan domain"
                  className="text-[#8B6D59] hover:text-[#2A1810] p-1 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pl-8">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(unauthorizedDomain);
                      pushToast('success', 'Domain Disalin', `"${unauthorizedDomain}" siap ditempel di Firebase Console.`);
                    } catch {
                      pushToast('info', 'Salin Manual', `Salin domain: ${unauthorizedDomain}`);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Domain ({unauthorizedDomain})</span>
                </button>

                {firebaseConfigInfo.projectId && (
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfigInfo.projectId}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
                  >
                    <span>Buka Pengaturan Auth Firebase</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-3 py-1.5 text-xs font-medium text-[#1D7A56] hover:underline"
                >
                  Coba Masuk Lagi
                </button>
              </div>
            </div>
          )}

          {/* Cloud Empty Prompt Banner */}
          {storageMode === 'cloud' && isCloudAdmin && !loading && buckets.length === 0 && !cloudSeeded && (
            <div className="bg-white border border-[#1D7A56]/40 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <Cloud className="w-5 h-5 text-[#1D7A56] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#2A1810]">
                    Cloud Firestore Masih Kosong
                  </h2>
                  <p className="text-xs text-[#6E5240] mt-1">
                    Inisialisasi 5 bucket wajib (bucket-akademik, bucket-dosen, bucket-materi, bucket-administrasi, bucket-arsip) beserta 19 folder dan 17 dokumen demo ke Cloud Firestore dalam satu langkah.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSeedCloud}
                disabled={isBusy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Database className="w-4 h-4" />
                <span>{isBusy ? 'Menyinkronkan...' : 'Inisialisasi 5 Bucket Default'}</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-28 bg-[#EFE2D1] border border-[#E4D3BE] rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : activeView.page === 'dashboard' ? (
            <DashboardView
              buckets={buckets}
              folders={folders}
              files={files}
              activityLogs={activityLogs}
              canMutate={canMutate}
              onNavigate={(view) => setActiveView(view)}
              onOpenCreateBucket={() => setIsCreateBucketOpen(true)}
            />
          ) : activeView.page === 'buckets' ? (
            <BucketsListView
              buckets={buckets}
              folders={folders}
              files={files}
              canMutate={canMutate}
              onNavigate={(view) => setActiveView(view)}
              onOpenCreateBucket={() => setIsCreateBucketOpen(true)}
              onRequestDeleteBucket={(bucket) =>
                setDeleteTarget({
                  type: 'bucket',
                  bucket,
                  folderCount: folders.filter((f) => f.bucketId === bucket.id).length,
                  fileCount: files.filter((f) => f.bucketId === bucket.id).length,
                })
              }
            />
          ) : activeView.page === 'bucket-detail' && activeBucket ? (
            <BucketDetailView
              bucket={activeBucket}
              allFolders={folders}
              allFiles={files}
              activeFolderId={activeView.folderId}
              uploadQueue={uploadQueue}
              canMutate={canMutate}
              onNavigate={(view) => setActiveView(view)}
              onOpenCreateFolder={(parentFolderId) =>
                setCreateFolderContext({ bucket: activeBucket, parentFolderId })
              }
              onUploadFiles={handleUploadFiles}
              onPreviewFile={(file) => setPreviewFile(file)}
              onDownloadFile={handleDownloadFile}
              onRequestDeleteFile={(file) => setDeleteTarget({ type: 'file', file })}
              onRequestDeleteFolder={(folder) => {
                const folderIds = new Set<string>([folder.id]);
                let added = true;
                while (added) {
                  added = false;
                  for (const candidate of folders) {
                    if (
                      candidate.bucketId === folder.bucketId &&
                      candidate.parentFolderId &&
                      folderIds.has(candidate.parentFolderId) &&
                      !folderIds.has(candidate.id)
                    ) {
                      folderIds.add(candidate.id);
                      added = true;
                    }
                  }
                }
                setDeleteTarget({
                  type: 'folder',
                  folder,
                  subfolderCount: Math.max(0, folderIds.size - 1),
                  fileCount: files.filter(
                    (f) => f.bucketId === folder.bucketId && folderIds.has(f.folderId)
                  ).length,
                });
              }}
              onRequestDeleteBucket={(bucket) =>
                setDeleteTarget({
                  type: 'bucket',
                  bucket,
                  folderCount: folders.filter((f) => f.bucketId === bucket.id).length,
                  fileCount: files.filter((f) => f.bucketId === bucket.id).length,
                })
              }
            />
          ) : activeView.page === 'search' ? (
            <SearchView
              buckets={buckets}
              files={files}
              initialQuery={searchInitialQuery}
              onNavigate={(view) => setActiveView(view)}
              onPreviewFile={(file) => setPreviewFile(file)}
              onDownloadFile={handleDownloadFile}
            />
          ) : activeView.page === 'settings' ? (
            <SettingsView
              storageMode={storageMode}
              user={user}
              isCloudAdmin={isCloudAdmin}
              cloudSeeded={cloudSeeded}
              isBusy={isBusy}
              onSwitchMode={handleSwitchMode}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onSeedCloud={handleSeedCloud}
              onResetLocal={handleResetLocal}
            />
          ) : (
            <BucketsListView
              buckets={buckets}
              folders={folders}
              files={files}
              canMutate={canMutate}
              onNavigate={(view) => setActiveView(view)}
              onOpenCreateBucket={() => setIsCreateBucketOpen(true)}
              onRequestDeleteBucket={(bucket) =>
                setDeleteTarget({
                  type: 'bucket',
                  bucket,
                  folderCount: folders.filter((f) => f.bucketId === bucket.id).length,
                  fileCount: files.filter((f) => f.bucketId === bucket.id).length,
                })
              }
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <CreateBucketModal
        isOpen={isCreateBucketOpen}
        existingNames={buckets.map((b) => b.name)}
        onClose={() => setIsCreateBucketOpen(false)}
        onSubmit={handleCreateBucket}
      />

      <CreateFolderModal
        isOpen={Boolean(createFolderContext)}
        bucketName={createFolderContext?.bucket.name || ''}
        parentFolderName={
          createFolderContext?.parentFolderId
            ? folders.find((f) => f.id === createFolderContext.parentFolderId)?.name
            : undefined
        }
        existingFolderNames={
          createFolderContext
            ? folders
                .filter(
                  (f) =>
                    f.bucketId === createFolderContext.bucket.id &&
                    f.parentFolderId === createFolderContext.parentFolderId
                )
                .map((f) => f.name)
            : []
        }
        onClose={() => setCreateFolderContext(null)}
        onSubmit={handleCreateFolder}
      />

      <ConfirmDeleteModal
        target={deleteTarget}
        isDeleting={isDeleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onDownload={handleDownloadFile}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
