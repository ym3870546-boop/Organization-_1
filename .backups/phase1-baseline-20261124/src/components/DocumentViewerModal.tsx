import React, { useEffect, useState } from 'react';
import { Download, FileText, X } from 'lucide-react';
import { loadChunkedFileBytes } from '../services/chunkedStorage';
import { Language, ProjectDocument } from '../types/bunyan';

interface DocumentViewerModalProps {
  docItem: ProjectDocument | null;
  onClose: () => void;
  lang: Language;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  docItem,
  onClose,
  lang,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const isAr = lang === 'ar';

  useEffect(() => {
    let revokedUrl: string | null = null;
    setLoadError(false);

    if (!docItem) {
      setObjectUrl(null);
      return;
    }

    if (docItem.localDataUrl) {
      setObjectUrl(docItem.localDataUrl);
      return;
    }

    if (docItem.manifestId) {
      setLoading(true);
      loadChunkedFileBytes(docItem.manifestId)
        .then((bytes) => {
          if (bytes) {
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            const blob = new Blob([copy.buffer], { type: docItem.mimeType });
            revokedUrl = URL.createObjectURL(blob);
            setObjectUrl(revokedUrl);
          } else {
            setObjectUrl(null);
            setLoadError(true);
          }
        })
        .catch(() => {
          setObjectUrl(null);
          setLoadError(true);
        })
        .finally(() => setLoading(false));
    } else {
      setObjectUrl(null);
    }

    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [docItem]);

  if (!docItem) return null;

  const isImage = docItem.mimeType.startsWith('image/');
  const isPdf = docItem.mimeType === 'application/pdf';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[82vh] flex flex-col holo-card rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-cyan-500/20">
          <div className="flex items-center gap-3 min-w-0">
            <FileText className="w-5 h-5 text-cyan-600 dark:text-[#00F0FF] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {docItem.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {docItem.category} · {(docItem.sizeBytes / 1024).toFixed(1)} KB · {docItem.uploadedAt}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {objectUrl && (
              <a
                href={objectUrl}
                download={docItem.name}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#1677FF] text-[#050B18] font-bold text-xs shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تنزيل' : 'Download'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 dark:bg-[#050B18] flex items-center justify-center overflow-auto p-4">
          {loading ? (
            <div className="text-sm text-cyan-600 dark:text-[#00F0FF] font-mono">
              {isAr ? 'جاري تجميع أجزاء الملف من السحابة...' : 'Reassembling 800KB binary chunks...'}
            </div>
          ) : objectUrl && isImage ? (
            <img
              src={objectUrl}
              alt={docItem.name}
              className="max-w-full max-h-full object-contain rounded-lg border border-slate-200 dark:border-cyan-500/20"
            />
          ) : objectUrl && isPdf ? (
            <iframe
              src={objectUrl}
              title={docItem.name}
              className="w-full h-full rounded-lg border border-slate-200 dark:border-cyan-500/20 bg-white"
            />
          ) : (
            <div className="max-w-md text-center space-y-3 p-6 holo-card rounded-2xl">
              <FileText className="w-10 h-10 text-cyan-600 dark:text-[#00F0FF] mx-auto" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {docItem.name}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {loadError
                  ? isAr
                    ? 'تعذر استرجاع الأجزاء الثنائية للملف من السحابة حالياً. تأكد من الاتصال أو أعد رفع النسخة المحلية.'
                    : 'Unable to retrieve cloud binary chunks right now. Check connectivity or re-upload the local file.'
                  : isAr
                    ? 'هذا المستند مسجل كمرجع مشروع معتمد. يمكنك رفع ملفات PDF أو صور مخططات جديدة لمعاينتها وتخزينها مجزأة (800KB).'
                    : 'Registered project document metadata. Upload a local PDF or CAD image to preview and persist 800KB chunks.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
