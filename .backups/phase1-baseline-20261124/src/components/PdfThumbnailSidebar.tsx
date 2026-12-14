import React, { useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { FileText } from 'lucide-react';
import { Language, TakeoffSheet } from '../types/bunyan';

interface PdfThumbnailSidebarProps {
  lang: Language;
  sheets: TakeoffSheet[];
  activeSheetId: string;
  onSelectSheet: (sheetId: string) => void;
  pdfDoc: PDFDocumentProxy | null;
  activePdfPage: number;
  onSelectPdfPage: (pageNum: number) => void;
}

const PdfThumbCanvas: React.FC<{ pdfDoc: PDFDocumentProxy; pageNumber: number }> = ({
  pdfDoc,
  pageNumber,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;
      const vp = page.getViewport({ scale: 0.16 });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = vp.width;
      canvas.height = vp.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
    }
    void draw();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber]);

  return <canvas ref={canvasRef} className="w-full h-auto rounded bg-white" />;
};

export const PdfThumbnailSidebar: React.FC<PdfThumbnailSidebarProps> = ({
  lang,
  sheets,
  activeSheetId,
  onSelectSheet,
  pdfDoc,
  activePdfPage,
  onSelectPdfPage,
}) => {
  const isAr = lang === 'ar';

  return (
    <div className="w-48 shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between">
        <span>{pdfDoc ? (isAr ? 'صفحات PDF' : 'PDF Pages') : isAr ? 'اللوحات الهندسية' : 'Blueprint Sheets'}</span>
        <span className="font-mono text-slate-400">
          {pdfDoc ? pdfDoc.numPages : sheets.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {pdfDoc
          ? Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1).map((pageNum) => {
              const active = pageNum === activePdfPage;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => onSelectPdfPage(pageNum)}
                  className={`w-full p-2 rounded-lg border text-start transition-colors ${
                    active
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <PdfThumbCanvas pdfDoc={pdfDoc} pageNumber={pageNum} />
                  <div className="mt-1.5 text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {isAr ? `صفحة ${pageNum}` : `Page ${pageNum}`}
                  </div>
                </button>
              );
            })
          : sheets.map((s) => {
              const active = s.id === activeSheetId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSheet(s.id)}
                  className={`w-full p-2.5 rounded-lg border text-start transition-colors space-y-1.5 ${
                    active
                      ? 'border-amber-500 bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <div className="h-20 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-slate-200 dark:border-slate-700">
                    <FileText
                      className={`w-6 h-6 ${
                        active ? 'text-amber-600' : 'text-slate-400'
                      }`}
                    />
                  </div>
                  <div className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                    {s.code} · {s.scaleLabel}
                  </div>
                  <div className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">
                    {isAr ? s.title : s.titleEn}
                  </div>
                </button>
              );
            })}
      </div>
    </div>
  );
};
