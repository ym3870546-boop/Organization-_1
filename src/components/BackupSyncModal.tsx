import React, { useRef, useState } from 'react';
import { AlertTriangle, CloudUpload, Download, Upload, X, CheckCircle2 } from 'lucide-react';
import {
  BackupData,
  GovernmentTransaction,
  Language,
  Project,
  RateLibraryItem,
} from '../types/bunyan';
import {
  MAX_BACKUP_FILE_BYTES,
  validateBackupJsonString,
} from '../utils/backupValidator';

interface BackupSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  projects: Project[];
  transactions: GovernmentTransaction[];
  rateLibrary: RateLibraryItem[];
  onImportBackup: (data: BackupData) => void;
  onSyncAllToCloud: () => Promise<void>;
  isCloudSignedIn: boolean;
}

export const BackupSyncModal: React.FC<BackupSyncModalProps> = ({
  isOpen,
  onClose,
  lang,
  projects,
  transactions,
  rateLibrary,
  onImportBackup,
  onSyncAllToCloud,
  isCloudSignedIn,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'success' | 'error'>('success');
  const [syncing, setSyncing] = useState(false);

  if (!isOpen) return null;
  const isAr = lang === 'ar';

  const handleExportJson = () => {
    const payload: BackupData = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      projects,
      transactions,
      rateLibrary,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bunyan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusTone('success');
    setStatusMsg(
      isAr
        ? 'تم تصدير النسخة الاحتياطية الكاملة بنجاح.'
        : 'Full JSON backup exported successfully.'
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_FILE_BYTES) {
        throw new Error('File exceeds 25MB limit');
      }
      const text = await file.text();
      const validation = validateBackupJsonString(text);
      if (!validation.ok) {
        throw new Error(validation.message);
      }
      const parsed = validation.data;
      onImportBackup(parsed);
      setStatusTone('success');
      setStatusMsg(
        isAr
          ? `تم استيراد ${parsed.projects.length} مشاريع و ${parsed.transactions.length} معاملات حكومية.`
          : `Imported ${parsed.projects.length} projects and ${parsed.transactions.length} transactions.`
      );
    } catch (err) {
      setStatusTone('error');
      setStatusMsg(
        isAr
          ? `ملف النسخة الاحتياطية غير صالح (${err instanceof Error ? err.message : 'خطأ في البنية'}).`
          : `Invalid JSON backup file: ${err instanceof Error ? err.message : 'schema error'}`
      );
    }
    e.target.value = '';
  };

  const handleCloudPush = async () => {
    setSyncing(true);
    setStatusMsg(null);
    try {
      await onSyncAllToCloud();
      setStatusTone('success');
      setStatusMsg(
        isAr
          ? 'تمت مزامنة كافة المشاريع والمعاملات مع Firestore بنجاح.'
          : 'All projects & transactions synced to Cloud Firestore.'
      );
    } catch (err) {
      setStatusTone('error');
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isAr ? 'النسخ الاحتياطي والمزامنة السحابية' : 'JSON Backup & Cloud Sync'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200 dark:border-white/10">
              <div className="text-lg font-mono font-bold text-sky-700 dark:text-[#00F0FF]">
                {projects.length}
              </div>
              <div className="text-xs text-slate-500">{isAr ? 'مشاريع' : 'Projects'}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200 dark:border-white/10">
              <div className="text-lg font-mono font-bold text-amber-600 dark:text-[#D6A64F]">
                {transactions.length}
              </div>
              <div className="text-xs text-slate-500">{isAr ? 'معاملات' : 'Gov Tx'}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050B18]/75 border border-slate-200 dark:border-white/10">
              <div className="text-lg font-mono font-bold text-emerald-600 dark:text-[#00E5A8]">
                {rateLibrary.length}
              </div>
              <div className="text-xs text-slate-500">{isAr ? 'بنود أسعار' : 'UAE Rates'}</div>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 dark:border-white/15 hover:border-amber-500 dark:hover:border-[#D6A64F] bg-slate-50 dark:bg-[#050B18]/70 text-sm font-medium text-slate-900 dark:text-white transition-colors"
            >
              <span>
                {isAr
                  ? 'تصدير نسخة احتياطية شاملة (JSON)'
                  : 'Export Complete Workspace Backup (JSON)'}
              </span>
              <Download className="w-4 h-4 text-amber-600 dark:text-[#D6A64F]" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 dark:border-white/15 hover:border-sky-500 dark:hover:border-[#00F0FF] bg-slate-50 dark:bg-[#050B18]/70 text-sm font-medium text-slate-900 dark:text-white transition-colors"
            >
              <span>
                {isAr
                  ? 'استيراد واستعادة ملف نسخة احتياطية (JSON)'
                  : 'Import & Restore Workspace Backup (JSON)'}
              </span>
              <Upload className="w-4 h-4 text-sky-500 dark:text-[#00F0FF]" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              disabled={!isCloudSignedIn || syncing}
              onClick={handleCloudPush}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-gradient-to-l from-[#00F0FF] to-[#1677FF] hover:brightness-110 disabled:opacity-50 text-[#050B18] text-sm font-bold transition-all"
            >
              <span>
                {syncing
                  ? isAr
                    ? 'جاري المزامنة مع السحابة...'
                    : 'Syncing to Cloud Firestore...'
                  : isCloudSignedIn
                    ? isAr
                      ? 'رفع ومزامنة البيانات الحالية إلى Firestore'
                      : 'Push Current Workspace to Cloud Firestore'
                    : isAr
                      ? 'سجل الدخول السحابي لتفعيل المزامنة المباشرة'
                      : 'Sign in with Google to enable Cloud Push'}
              </span>
              <CloudUpload className="w-4 h-4" />
            </button>
          </div>

          {statusMsg && (
            <div
              className={`flex items-center gap-2 p-3 rounded-lg text-xs ${
                statusTone === 'error'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {statusTone === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMsg}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
