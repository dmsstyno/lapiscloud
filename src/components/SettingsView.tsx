import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  HardDrive,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  firebaseConfigInfo,
  isFirebaseConfigured,
  testFirestoreConnection,
} from '../lib/firebase';
import type { StorageMode } from '../types/storage';

interface SettingsViewProps {
  storageMode: StorageMode;
  user: User | null;
  isCloudAdmin: boolean;
  cloudSeeded: boolean;
  isBusy: boolean;
  onSwitchMode: (mode: StorageMode) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSeedCloud: () => void;
  onResetLocal: () => void;
}

export function SettingsView({
  storageMode,
  user,
  isCloudAdmin,
  cloudSeeded,
  isBusy,
  onSwitchMode,
  onSignIn,
  onSignOut,
  onSeedCloud,
  onResetLocal,
}: SettingsViewProps) {
  const [connResult, setConnResult] = useState<string | null>(null);
  const [testingConn, setTestingConn] = useState(false);

  const handleTestConnection = async () => {
    setTestingConn(true);
    const res = await testFirestoreConnection();
    setTestingConn(false);
    setConnResult(
      res.ok
        ? 'Koneksi ke Cloud Firestore aktif dan merespons.'
        : 'Tidak dapat menjangkau Cloud Firestore (offline atau belum terkonfigurasi).'
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#2A1810]">
          Pengaturan Sistem & Penyimpanan
        </h1>
        <p className="text-sm text-[#6E5240] mt-1">
          Kelola pemisahan mode penyimpanan lokal dan Cloud Firestore/Firebase Storage serta autentikasi administrator.
        </p>
      </div>

      {/* Mode Selection */}
      <section className="bg-white border border-[#E4D3BE] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-[#2A1810]">
            Arsitektur Mode Penyimpanan
          </h2>
          <p className="text-xs text-[#6E5240] mt-1">
            Aplikasi memisahkan secara tegas antara penyimpanan demonstrasi lokal di browser dengan penyimpanan cloud terpusat menggunakan Firebase.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Local Mode Option */}
          <div
            className={`rounded-xl p-5 border transition-colors ${
              storageMode === 'local'
                ? 'border-[#1D7A56] bg-[#1D7A56]/5'
                : 'border-[#E4D3BE] bg-[#FBF6EE]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <HardDrive className="w-5 h-5 text-[#D4891C]" />
                <h3 className="font-semibold text-sm text-[#2A1810]">
                  Mode Demonstrasi Lokal
                </h3>
              </div>
              {storageMode === 'local' && (
                <span className="text-xs font-semibold text-[#1D7A56]">Aktif</span>
              )}
            </div>
            <p className="text-xs text-[#6E5240] mt-2.5 leading-relaxed">
              Metadata tersimpan di <span className="font-mono-tabular text-[#2A1810] font-medium">localStorage</span> dan file biner asli tersimpan di <span className="font-mono-tabular text-[#2A1810] font-medium">IndexedDB</span> browser. Siap digunakan langsung untuk demonstrasi tanpa autentikasi.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {storageMode !== 'local' && (
                <button
                  type="button"
                  onClick={() => onSwitchMode('local')}
                  className="px-3.5 py-2 text-xs font-medium text-[#2A1810] bg-[#EFE3D3] hover:bg-[#E4D3BE] rounded-lg transition-colors"
                >
                  Aktifkan Mode Lokal
                </button>
              )}
              <button
                type="button"
                onClick={onResetLocal}
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4D3426] hover:text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Data Demo Lokal</span>
              </button>
            </div>
          </div>

          {/* Cloud Mode Option */}
          <div
            className={`rounded-xl p-5 border transition-colors ${
              storageMode === 'cloud'
                ? 'border-[#1D7A56] bg-[#1D7A56]/5'
                : 'border-[#E4D3BE] bg-[#FBF6EE]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Cloud className="w-5 h-5 text-[#1D7A56]" />
                <h3 className="font-semibold text-sm text-[#2A1810]">
                  Mode Cloud Nyata (Firebase)
                </h3>
              </div>
              {storageMode === 'cloud' && (
                <span className="text-xs font-semibold text-[#1D7A56]">Aktif</span>
              )}
            </div>
            <p className="text-xs text-[#6E5240] mt-2.5 leading-relaxed">
              Metadata bucket, folder, file, dan log audit disimpan terpusat di <span className="font-mono-tabular text-[#2A1810] font-medium">Cloud Firestore</span>. Pengunjung dapat melihat & mengunduh secara real-time, sedangkan pengelolaan (buat/upload/hapus) dikunci khusus untuk Administrator.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {storageMode !== 'cloud' ? (
                <button
                  type="button"
                  onClick={() => onSwitchMode('cloud')}
                  disabled={!isFirebaseConfigured || isBusy}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors disabled:opacity-50"
                >
                  {isCloudAdmin ? 'Gunakan Mode Cloud Admin' : 'Lihat Mode Cloud (Baca Saja)'}
                </button>
              ) : isCloudAdmin && user ? (
                <button
                  type="button"
                  onClick={onSeedCloud}
                  disabled={isBusy || cloudSeeded}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors disabled:opacity-50"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>
                    {cloudSeeded
                      ? '5 Bucket Wajib Sudah di Cloud'
                      : 'Inisialisasi 5 Bucket Default ke Cloud'}
                  </span>
                </button>
              ) : (
                <span className="text-xs font-medium text-[#6E5240]">
                  Aktif dalam mode baca-saja publik
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Admin Authentication */}
      <section className="bg-white border border-[#E4D3BE] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#1D7A56] shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#2A1810]">
                Autentikasi Administrator Institusi
              </h2>
              <p className="text-xs text-[#6E5240] mt-0.5">
                Akses penulisan dan pengelolaan Cloud Firestore dibatasi hanya untuk administrator terverifikasi.
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#2A1810] bg-[#F5ECE0] hover:bg-[#EBDEC9] rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar ({user.email})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D7A56] hover:bg-[#166244] rounded-lg transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk dengan Akun Google Admin</span>
            </button>
          )}
        </div>
      </section>

      {/* Firebase Project Telemetry */}
      <section className="bg-white border border-[#E4D3BE] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-display text-base font-semibold text-[#2A1810]">
              Konfigurasi Proyek Firebase
            </h2>
            <p className="text-xs text-[#6E5240] mt-0.5">
              Dapat dikonfigurasi melalui <span className="font-mono-tabular text-[#2A1810] font-medium">firebase-applet-config.json</span> atau environment variables (<span className="font-mono-tabular text-[#2A1810] font-medium">VITE_FIREBASE_*</span>).
            </p>
          </div>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConn}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#2A1810] bg-[#FBF6EE] border border-[#DFCBB3] hover:border-[#C8B094] rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testingConn ? 'animate-spin' : ''}`} />
            <span>Uji Koneksi Firestore</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
          <div className="bg-[#FBF6EE] border border-[#E4D3BE] rounded-lg p-3.5">
            <p className="text-[#6E5240]">Firebase Project ID</p>
            <p className="mt-1 font-mono-tabular text-[#2A1810] font-medium">
              {firebaseConfigInfo.projectId || 'Belum dikonfigurasi'}
            </p>
          </div>
          <div className="bg-[#FBF6EE] border border-[#E4D3BE] rounded-lg p-3.5">
            <p className="text-[#6E5240]">Firestore Database ID</p>
            <p className="mt-1 font-mono-tabular text-[#2A1810] font-medium truncate">
              {firebaseConfigInfo.firestoreDatabaseId || '(default)'}
            </p>
          </div>
          <div className="bg-[#FBF6EE] border border-[#E4D3BE] rounded-lg p-3.5">
            <p className="text-[#6E5240]">Storage Bucket</p>
            <p className="mt-1 font-mono-tabular text-[#2A1810] font-medium truncate">
              {firebaseConfigInfo.storageBucket || 'Belum dikonfigurasi'}
            </p>
          </div>
          <div className="bg-[#FBF6EE] border border-[#E4D3BE] rounded-lg p-3.5">
            <p className="text-[#6E5240]">Auth Domain</p>
            <p className="mt-1 font-mono-tabular text-[#2A1810] font-medium truncate">
              {firebaseConfigInfo.authDomain || 'Belum dikonfigurasi'}
            </p>
          </div>
        </div>

        {connResult && (
          <div className="flex items-center gap-2 text-xs text-[#1D7A56] pt-1 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{connResult}</span>
          </div>
        )}
      </section>
    </div>
  );
}
