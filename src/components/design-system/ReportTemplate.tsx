import React from 'react';
import { Language } from '../../types/bunyan';

interface ReportTemplateProps {
  lang: Language;
  reportRef?: React.Ref<HTMLDivElement>;
  reportTitle: string;
  reportSubtitle: string;
  referenceCode: string;
  metadataPairs?: { label: string; value: string }[];
  children: React.ReactNode;
}

export const ReportTemplate: React.FC<ReportTemplateProps> = ({
  lang,
  reportRef,
  reportTitle,
  reportSubtitle,
  referenceCode,
  metadataPairs = [],
  children,
}) => {
  const isAr = lang === 'ar';
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div
      ref={reportRef}
      dir={isAr ? 'rtl' : 'ltr'}
      className="max-w-[820px] mx-auto bg-white text-slate-900 p-8 sm:p-10 rounded-xl shadow-lg border border-slate-200 space-y-6 print:shadow-none print:border-0 print:p-2"
    >
      {/* Official Metallic Silver BUNYAN Corporate Engineering Letterhead */}
      <header className="border-b-2 border-slate-900 pb-5 space-y-4">
        <div
          className="flex items-center justify-between gap-4 px-4 py-3 rounded-lg border border-slate-300"
          style={{
            background: 'linear-gradient(135deg, #080F1F 0%, #101B30 60%, #1E293B 100%)',
          }}
        >
          <div className="flex items-center gap-3">
            {/* Metallic Silver Architectural Emblem */}
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="bunyanSilverCrest" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#F8FAFC" />
                  <stop offset="50%" stopColor="#CBD5E1" />
                  <stop offset="100%" stopColor="#94A3B8" />
                </linearGradient>
              </defs>
              <rect x="1" y="1" width="34" height="34" rx="8" stroke="url(#bunyanSilverCrest)" strokeWidth="1.5" fill="#050B18" />
              <path d="M18 6L28 12V24L18 30L8 24V12L18 6Z" stroke="url(#bunyanSilverCrest)" strokeWidth="1.5" />
              <path d="M18 6V18M18 18L28 12M18 18L8 12M18 18V30" stroke="#00F0FF" strokeWidth="1.2" />
            </svg>
            <div>
              <div
                className="text-sm font-bold tracking-wide"
                style={{ color: '#E2E8F0' }}
              >
                {isAr ? 'منصة بنيان | BUNYAN 5D BIM' : 'BUNYAN | 5D BIM ENTERPRISE'}
              </div>
              <div className="text-[10px] font-mono tracking-wider" style={{ color: '#94A3B8' }}>
                SHARJAH MUNICIPALITY ENGINEERING DIGITAL TWIN
              </div>
            </div>
          </div>

          <div className="text-end font-mono text-[11px]">
            <div className="font-bold" style={{ color: '#F1F5F9' }}>
              {referenceCode}
            </div>
            <div style={{ color: '#CBD5E1' }}>{today}</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-950">{reportTitle}</h1>
            <p className="text-xs text-slate-600">{reportSubtitle}</p>
          </div>
          <div className="text-[11px] font-mono text-slate-500 sm:text-end shrink-0">
            {isAr ? 'إمارة الشارقة · الإمارات العربية المتحدة' : 'Emirate of Sharjah · UAE'}
          </div>
        </div>
      </header>

      {/* Metadata Grid */}
      {metadataPairs.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          {metadataPairs.map((pair) => (
            <div key={pair.label} className="min-w-0">
              <div className="text-slate-500 text-[11px]">{pair.label}</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">{pair.value}</div>
            </div>
          ))}
        </section>
      )}

      {/* Body Content */}
      <div className="space-y-6">{children}</div>

      {/* Corporate Sign-Off & Authentication Footer */}
      <footer className="pt-6 border-t-2 border-slate-300 space-y-4">
        <div className="grid grid-cols-3 gap-4 text-xs text-slate-600">
          <div>
            <div className="font-semibold text-slate-800">
              {isAr ? 'إعداد: قسم الهندسة وحصر الكميات' : 'Prepared By: Engineering & QS'}
            </div>
            <div className="mt-7 border-b border-dashed border-slate-400 w-36" />
          </div>
          <div>
            <div className="font-semibold text-slate-800">
              {isAr ? 'مراجعة: مدير المشاريع' : 'Reviewed By: Project Director'}
            </div>
            <div className="mt-7 border-b border-dashed border-slate-400 w-36" />
          </div>
          <div className="text-end">
            <div className="font-semibold text-slate-800">
              {isAr ? 'اعتماد الإدارة التنفيذية' : 'Executive Approval'}
            </div>
            <div className="mt-7 border-b border-dashed border-slate-400 w-36 ms-auto" />
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-[10px] font-mono text-slate-400">
          <span>BUNYAN CORE SYSTEM · OFFICIAL ENGINEERING RECORD</span>
          <span>{isAr ? 'توقيع رقمي موثق · A4 Print-Ready' : 'VERIFIED DIGITAL TWIN · A4'}</span>
        </div>
      </footer>
    </div>
  );
};
