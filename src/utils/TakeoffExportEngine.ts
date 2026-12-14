import * as XLSX from 'xlsx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  Project,
  RateLibraryItem,
  TakeoffMeasurement,
  TakeoffProjectSummary,
} from '../types/bunyan';
import { CATEGORY_LABELS } from '../i18n/translations';

export function exportTakeoffToExcel(
  project: Project,
  measurements: TakeoffMeasurement[],
  summary: TakeoffProjectSummary,
  rateLibrary: RateLibraryItem[]
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary
  const summaryRows = [
    ['Bunyan Core System — 5D BOQ & Quantity Takeoff Export'],
    ['Project Code', project.code],
    ['Project Name (AR)', project.name],
    ['Project Name (EN)', project.nameEn],
    ['Permit Number', project.permitNumber],
    ['Licensing Authority', project.licensingAuthority],
    [],
    ['Financial Summary (AED)', 'Amount (AED)'],
    ['Direct Works Subtotal', summary.subtotalAED],
    [`Site Overhead (${summary.overheadPercentage}%)`, summary.overheadAED],
    [`Contractor Profit (${summary.profitPercentage}%)`, summary.profitAED],
    ['Net Total Before UAE VAT', summary.netBeforeVatAED],
    [`UAE VAT (${summary.vatPercentage}%)`, summary.vatAED],
    ['GRAND TOTAL (INCL. 5% UAE VAT)', summary.grandTotalAED],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary_AED');

  // Sheet 2: Category BOQ Breakdown
  const catHeader = ['Category Code', 'Category (EN)', 'Category (AR)', 'Items', 'Total Qty', 'Subtotal (AED)'];
  const catRows = summary.categoryBreakdown.map((c) => [
    c.category,
    CATEGORY_LABELS[c.category]?.en || c.category,
    CATEGORY_LABELS[c.category]?.ar || c.category,
    c.measurementCount,
    Number(c.totalQuantity.toFixed(3)),
    Number(c.subtotalAED.toFixed(2)),
  ]);
  const wsCats = XLSX.utils.aoa_to_sheet([catHeader, ...catRows]);
  XLSX.utils.book_append_sheet(wb, wsCats, 'BOQ_Categories');

  // Sheet 3: Detailed Measurements Log
  const measHeader = [
    'ID',
    'Sheet ID',
    'Page',
    'Category',
    'Tool',
    'Description (EN)',
    'Description (AR)',
    'Rate Code',
    'Raw Value',
    'Multiplier',
    'Height/Depth',
    'Final Quantity',
    'Unit',
    'Unit Rate (AED)',
    'Total Cost (AED)',
  ];
  const measRows = measurements.map((m) => [
    m.id,
    m.sheetId,
    m.pageNumber,
    m.category,
    m.tool,
    m.labelEn,
    m.label,
    m.rateItemId,
    m.rawValue,
    m.multiplier,
    m.heightOrDepth ?? '',
    m.finalQuantity,
    m.unit,
    m.unitRateAED,
    m.totalCostAED,
  ]);
  const wsMeas = XLSX.utils.aoa_to_sheet([measHeader, ...measRows]);
  XLSX.utils.book_append_sheet(wb, wsMeas, 'Takeoff_Measurements');

  // Sheet 4: UAE Rate Library
  const rateHeader = ['Code', 'Category', 'Item Name (EN)', 'Item Name (AR)', 'Unit', 'Rate (AED)', 'Spec'];
  const rateRows = rateLibrary.map((r) => [
    r.code,
    r.category,
    r.nameEn,
    r.name,
    r.unit,
    r.rateAED,
    r.specEn,
  ]);
  const wsRates = XLSX.utils.aoa_to_sheet([rateHeader, ...rateRows]);
  XLSX.utils.book_append_sheet(wb, wsRates, 'UAE_Rate_Library');

  XLSX.writeFile(wb, `${project.code}_5D_BOQ_Takeoff.xlsx`);
}

const UNSUPPORTED_COLOR_FN_RE = /(?:oklch|oklab|lch|lab|color-mix|color)\(/i;

const COLOR_CSS_PROPS: readonly string[] = [
  'color',
  'background-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'text-decoration-color',
  'column-rule-color',
  'caret-color',
  'accent-color',
  '-webkit-text-fill-color',
  '-webkit-text-stroke-color',
  'fill',
  'stroke',
  'stop-color',
  'flood-color',
  'lighting-color',
];

const COMPLEX_COLOR_CSS_PROPS: readonly string[] = [
  'background-image',
  'box-shadow',
  'text-shadow',
];

function createColorNormalizer(): (rawColor: string) => string {
  const cache = new Map<string, string>();
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  return (rawColor: string): string => {
    const trimmed = rawColor.trim();
    if (!trimmed || trimmed === 'none' || trimmed === 'transparent') {
      return trimmed;
    }
    const cached = cache.get(trimmed);
    if (cached) return cached;

    if (!ctx) return '#0f172a';
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = trimmed;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      const rgba =
        a === 255
          ? `rgb(${r}, ${g}, ${b})`
          : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
      cache.set(trimmed, rgba);
      return rgba;
    } catch {
      return '#0f172a';
    }
  };
}

function replaceColorFunctionsInValue(
  input: string,
  normalizeColor: (raw: string) => string,
  skipIfContainsVar = false
): string {
  if (!UNSUPPORTED_COLOR_FN_RE.test(input)) return input;

  let out = '';
  let i = 0;
  const lower = input.toLowerCase();
  const prefixes = ['color-mix(', 'oklch(', 'oklab(', 'color(', 'lch(', 'lab('];

  while (i < input.length) {
    let matchedPrefix: string | null = null;
    for (const p of prefixes) {
      if (lower.startsWith(p, i)) {
        matchedPrefix = p;
        break;
      }
    }

    if (!matchedPrefix) {
      out += input[i];
      i += 1;
      continue;
    }

    let depth = 0;
    let end = i;
    while (end < input.length) {
      const ch = input[end];
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) {
          end += 1;
          break;
        }
      }
      end += 1;
    }

    const expr = input.slice(i, end);
    if (skipIfContainsVar && expr.includes('var(')) {
      out += expr;
    } else {
      out += normalizeColor(expr);
    }
    i = end;
  }

  return out;
}

function sanitizeClonedDocumentForHtml2Canvas(clonedDoc: Document): void {
  const normalizeColor = createColorNormalizer();
  const win = clonedDoc.defaultView || window;

  // Phase 1: Snapshot & normalize computed colors on every element while CSS variables & rules are still active
  const elements: Element[] = [
    clonedDoc.documentElement,
    clonedDoc.body,
    ...Array.from(clonedDoc.body.querySelectorAll('*')),
  ].filter(Boolean);

  const pendingOverrides: {
    el: HTMLElement | SVGElement;
    prop: string;
    val: string;
  }[] = [];

  for (const el of elements) {
    const htmlEl = el as HTMLElement | SVGElement;
    if (!htmlEl.style) continue;
    const computed = win.getComputedStyle(el);

    for (const prop of COLOR_CSS_PROPS) {
      const val = computed.getPropertyValue(prop);
      if (val && UNSUPPORTED_COLOR_FN_RE.test(val)) {
        pendingOverrides.push({ el: htmlEl, prop, val: normalizeColor(val) });
      }
    }

    for (const prop of COMPLEX_COLOR_CSS_PROPS) {
      const val = computed.getPropertyValue(prop);
      if (val && UNSUPPORTED_COLOR_FN_RE.test(val)) {
        const replaced = replaceColorFunctionsInValue(val, normalizeColor, false);
        pendingOverrides.push({
          el: htmlEl,
          prop,
          val: UNSUPPORTED_COLOR_FN_RE.test(replaced) ? 'none' : replaced,
        });
      }
    }
  }

  for (const item of pendingOverrides) {
    item.el.style.setProperty(item.prop, item.val, 'important');
  }

  // Phase 2: Replace literal oklch/oklab/color() values in cloned <style> blocks
  const styleTags = clonedDoc.querySelectorAll('style');
  styleTags.forEach((styleTag) => {
    const cssText = styleTag.textContent;
    if (cssText && UNSUPPORTED_COLOR_FN_RE.test(cssText)) {
      styleTag.textContent = replaceColorFunctionsInValue(cssText, normalizeColor, true);
    }
  });
}

export async function exportElementToPdf(
  element: HTMLElement,
  fileName: string
): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    onclone: (clonedDoc) => {
      sanitizeClonedDocumentForHtml2Canvas(clonedDoc);
    },
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210mm
  const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297mm
  const marginXMm = 10;
  const marginTopMm = 10;
  const footerHeightMm = 14;
  const contentWidthMm = pageWidthMm - marginXMm * 2;
  const contentHeightMm = pageHeightMm - marginTopMm - footerHeightMm;

  const pxPerMm = canvas.width / contentWidthMm;
  const sliceHeightPx = Math.max(100, Math.floor(contentHeightMm * pxPerMm));
  const totalPages = Math.max(1, Math.ceil(canvas.height / sliceHeightPx));

  const pageCanvas = document.createElement('canvas');
  const pageCtx = pageCanvas.getContext('2d');

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    if (pageIdx > 0) {
      pdf.addPage();
    }

    const srcY = pageIdx * sliceHeightPx;
    const srcH = Math.min(sliceHeightPx, canvas.height - srcY);
    const renderedHeightMm = srcH / pxPerMm;

    pageCanvas.width = canvas.width;
    pageCanvas.height = srcH;
    if (pageCtx) {
      pageCtx.fillStyle = '#ffffff';
      pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      pageCtx.drawImage(
        canvas,
        0,
        srcY,
        canvas.width,
        srcH,
        0,
        0,
        canvas.width,
        srcH
      );
      const sliceImg = pageCanvas.toDataURL('image/png');
      pdf.addImage(
        sliceImg,
        'PNG',
        marginXMm,
        marginTopMm,
        contentWidthMm,
        renderedHeightMm
      );
    }

    // Official BUNYAN A4 Footer & Automatic Page Numbering
    const footerY = pageHeightMm - 8;
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.25);
    pdf.line(marginXMm, pageHeightMm - 12, pageWidthMm - marginXMm, pageHeightMm - 12);

    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      'BUNYAN | 5D BIM — Sharjah Municipality Engineering Standard',
      marginXMm,
      footerY
    );
    pdf.text(
      `Page ${pageIdx + 1} / ${totalPages}`,
      pageWidthMm - marginXMm,
      footerY,
      { align: 'right' }
    );
  }

  pdf.save(fileName);
}
