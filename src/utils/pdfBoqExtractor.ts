import {
  BOQ_CATALOG_16,
  BOQ_CATALOG_BY_CODE,
  isCatalogItemAllowedForDiscipline,
  type BoqCatalogItem,
  type DrawingDiscipline,
} from '../data/boqCatalog16.ts';
import type { RateLibraryItem, TakeoffMeasurement } from '../types/bunyan.ts';

export type ExtractionConfidence = 'confirmed' | 'estimated';

export interface ExtractionSourceReading {
  id: string;
  fileName: string;
  pageOrSchedule: string;
  quantity: number;
  confidence: ExtractionConfidence;
  discipline: DrawingDiscipline;
  dimensionNote?: string;
  extractedAt: string;
}

export interface PdfBoqDraftItem {
  code: string;
  categoryId: string;
  nameAr: string;
  nameEn: string;
  unit: BoqCatalogItem['unit'];
  quantity: number;
  psReferenceAED?: number;
  unitRateAED: number;
  byOwner: boolean;
  confidence: ExtractionConfidence;
  approved: boolean;
  needsReview: boolean;
  hasConflict: boolean;
  conflictResolved: boolean;
  sources: ExtractionSourceReading[];
  isConcreteVolume: boolean;
  needsVolumeDimensions: boolean;
  extractedAreaM2?: number;
  floorHeightM?: number;
  slabThicknessM?: number;
  notes?: string;
}

export interface UploadedBatchSummary {
  id: string;
  fileName: string;
  fileType: 'pdf' | 'dxf';
  discipline: DrawingDiscipline;
  extractedCount: number;
  mergedCount: number;
  conflictCount: number;
  warnings: string[];
  summaryNote?: string;
  uploadedAt: string;
}

export interface RawExtractedItemInput {
  catalogCode: string;
  quantity: number;
  confidence: ExtractionConfidence;
  pageOrSchedule: string;
  dimensionNote?: string;
  needsVolumeDimensions?: boolean;
  extractedAreaM2?: number;
}

export interface DraftMetricsSummary {
  totalExtractedItems: number;
  subtotalBeforeVatAED: number;
  vat5AED: number;
  grandTotalInclVatAED: number;
  needsReviewCount: number;
  estimatedCount: number;
  byOwnerCount: number;
  pricedCount: number;
  conflictCount: number;
  approvedCount: number;
}

export type DraftFilterTab =
  | 'all'
  | 'needs_review'
  | 'estimated'
  | 'by_owner'
  | 'priced';

export function buildInitialBoqDraft(): PdfBoqDraftItem[] {
  return [];
}

export function createDraftItemFromCatalog(
  cat: BoqCatalogItem,
  overrides?: Partial<PdfBoqDraftItem>
): PdfBoqDraftItem {
  const byOwner = overrides?.byOwner ?? cat.defaultByOwner;
  return {
    code: cat.code,
    categoryId: cat.categoryId,
    nameAr: cat.nameAr,
    nameEn: cat.nameEn,
    unit: cat.unit,
    quantity: overrides?.quantity ?? cat.defaultQty,
    psReferenceAED: cat.psReferenceAED,
    unitRateAED: byOwner ? 0 : overrides?.unitRateAED ?? cat.defaultRateAED,
    byOwner,
    confidence: overrides?.confidence ?? 'estimated',
    approved: overrides?.approved ?? true,
    needsReview: overrides?.needsReview ?? false,
    hasConflict: overrides?.hasConflict ?? false,
    conflictResolved: overrides?.conflictResolved ?? false,
    sources: overrides?.sources ?? [],
    isConcreteVolume: Boolean(cat.isConcreteVolume),
    needsVolumeDimensions: Boolean(overrides?.needsVolumeDimensions),
    extractedAreaM2: overrides?.extractedAreaM2,
    floorHeightM: overrides?.floorHeightM,
    slabThicknessM: overrides?.slabThicknessM,
    notes: overrides?.notes,
  };
}

/**
 * Merges a new file's extracted items into the active draft without erasing prior items.
 * - Filters by the selected drawing discipline (unless 'auto').
 * - Auto-deduplicates repeated catalog codes across sheets/disciplines and flags
 *   a conflict alert with exact fileName + pageOrSchedule references for manual review.
 */
export function mergeExtractedBatchIntoDraft(args: {
  existingDraft: PdfBoqDraftItem[];
  incomingItems: RawExtractedItemInput[];
  fileName: string;
  discipline: DrawingDiscipline;
  extractedAt?: string;
}): {
  nextDraft: PdfBoqDraftItem[];
  mergedCount: number;
  conflictCount: number;
  skippedByDisciplineCount: number;
} {
  const timestamp = args.extractedAt || new Date().toISOString();
  const byCode = new Map<string, PdfBoqDraftItem>();

  for (const item of args.existingDraft) {
    byCode.set(item.code, {
      ...item,
      sources: [...item.sources],
    });
  }

  let mergedCount = 0;
  let newConflictCount = 0;
  let skippedByDisciplineCount = 0;

  for (const raw of args.incomingItems) {
    const cleanCode = String(raw.catalogCode || '').trim();
    const cat = BOQ_CATALOG_BY_CODE.get(cleanCode);
    if (!cat) continue;

    if (!isCatalogItemAllowedForDiscipline(cat, args.discipline)) {
      skippedByDisciplineCount++;
      continue;
    }

    const parsedQty = Number.isFinite(raw.quantity) && raw.quantity >= 0
      ? Number(raw.quantity.toFixed(2))
      : cat.defaultQty;

    const reading: ExtractionSourceReading = {
      id: `src-${cleanCode}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fileName: args.fileName,
      pageOrSchedule: String(raw.pageOrSchedule || 'لوحة غير محددة').trim(),
      quantity: parsedQty,
      confidence: raw.confidence === 'confirmed' ? 'confirmed' : 'estimated',
      discipline: args.discipline,
      dimensionNote: raw.dimensionNote,
      extractedAt: timestamp,
    };

    const existing = byCode.get(cleanCode);
    if (!existing) {
      const needsConcreteDims =
        Boolean(cat.isConcreteVolume) &&
        (Boolean(raw.needsVolumeDimensions) || parsedQty === 0) &&
        typeof raw.extractedAreaM2 === 'number' &&
        raw.extractedAreaM2 > 0;

      const created = createDraftItemFromCatalog(cat, {
        quantity: parsedQty,
        confidence: reading.confidence,
        approved: reading.confidence === 'confirmed' && !needsConcreteDims,
        needsReview: reading.confidence === 'estimated' || needsConcreteDims,
        hasConflict: false,
        conflictResolved: false,
        sources: [reading],
        needsVolumeDimensions: needsConcreteDims,
        extractedAreaM2: raw.extractedAreaM2,
        floorHeightM: cat.code === '5.1' ? 3.2 : undefined,
        slabThicknessM: ['5.3', '4.4'].includes(cat.code) ? 0.22 : undefined,
        notes: raw.dimensionNote,
      });
      byCode.set(cleanCode, created);
      mergedCount++;
      continue;
    }

    // Existing item detected from another file or another page/schedule:
    // Prevent silent duplicate inflation! Keep one entry & raise conflict review if values come from distinct sources/pages.
    const sameFileAndPage = existing.sources.some(
      (s) =>
        s.fileName === reading.fileName &&
        s.pageOrSchedule === reading.pageOrSchedule &&
        Math.abs(s.quantity - reading.quantity) < 0.01
    );
    if (sameFileAndPage) {
      continue;
    }

    const updatedSources = [...existing.sources, reading];
    const hasQtyDiff = existing.sources.some(
      (s) => Math.abs(s.quantity - reading.quantity) > 0.01
    );
    const isCrossFileOrSheet = existing.sources.some(
      (s) => s.fileName !== reading.fileName || s.pageOrSchedule !== reading.pageOrSchedule
    );

    const raiseConflict = isCrossFileOrSheet && (hasQtyDiff || updatedSources.length >= 2);
    if (raiseConflict && !existing.hasConflict) {
      newConflictCount++;
    }

    // Keep confirmed reading if previous was estimated and new is confirmed; otherwise preserve existing quantity and flag conflict
    const preferNewConfirmed =
      existing.confidence === 'estimated' &&
      reading.confidence === 'confirmed' &&
      reading.quantity > 0;

    byCode.set(cleanCode, {
      ...existing,
      quantity: preferNewConfirmed ? reading.quantity : existing.quantity,
      confidence: preferNewConfirmed ? 'confirmed' : existing.confidence,
      hasConflict: raiseConflict ? true : existing.hasConflict,
      conflictResolved: raiseConflict ? false : existing.conflictResolved,
      needsReview: raiseConflict ? true : existing.needsReview,
      sources: updatedSources,
    });
    mergedCount++;
  }

  // Sort strictly according to canonical catalog order
  const orderMap = new Map(BOQ_CATALOG_16.map((c, idx) => [c.code, idx]));
  const nextDraft = Array.from(byCode.values()).sort(
    (a, b) => (orderMap.get(a.code) ?? 999) - (orderMap.get(b.code) ?? 999)
  );

  return {
    nextDraft,
    mergedCount,
    conflictCount: nextDraft.filter((i) => i.hasConflict && !i.conflictResolved).length + Math.max(0, newConflictCount - newConflictCount),
    skippedByDisciplineCount,
  };
}

/**
 * Recomputes concrete volume (m3) using inline Floor Height or Slab Thickness when PDF only shows area (m2).
 */
export function computeConcreteVolumeFromDimensions(args: {
  areaM2: number;
  floorHeightM?: number;
  slabThicknessM?: number;
}): number {
  const area = Number.isFinite(args.areaM2) && args.areaM2 > 0 ? args.areaM2 : 0;
  if (area <= 0) return 0;
  if (args.slabThicknessM && args.slabThicknessM > 0) {
    return Number((area * args.slabThicknessM).toFixed(2));
  }
  if (args.floorHeightM && args.floorHeightM > 0) {
    return Number((area * args.floorHeightM).toFixed(2));
  }
  return 0;
}

export function computeDraftMetrics(items: PdfBoqDraftItem[]): DraftMetricsSummary {
  let subtotal = 0;
  let needsReviewCount = 0;
  let estimatedCount = 0;
  let byOwnerCount = 0;
  let pricedCount = 0;
  let conflictCount = 0;
  let approvedCount = 0;

  for (const item of items) {
    const effectiveRate = item.byOwner ? 0 : item.unitRateAED;
    subtotal += item.quantity * effectiveRate;
    if (item.needsReview || (item.hasConflict && !item.conflictResolved)) {
      needsReviewCount++;
    }
    if (item.confidence === 'estimated') estimatedCount++;
    if (item.byOwner) byOwnerCount++;
    else pricedCount++;
    if (item.hasConflict && !item.conflictResolved) conflictCount++;
    if (item.approved) approvedCount++;
  }

  const vat5AED = Number((subtotal * 0.05).toFixed(2));
  const subtotalRounded = Number(subtotal.toFixed(2));
  return {
    totalExtractedItems: items.length,
    subtotalBeforeVatAED: subtotalRounded,
    vat5AED,
    grandTotalInclVatAED: Number((subtotalRounded + vat5AED).toFixed(2)),
    needsReviewCount,
    estimatedCount,
    byOwnerCount,
    pricedCount,
    conflictCount,
    approvedCount,
  };
}

export function matchesDraftFilter(item: PdfBoqDraftItem, filter: DraftFilterTab): boolean {
  switch (filter) {
    case 'needs_review':
      return item.needsReview || (item.hasConflict && !item.conflictResolved);
    case 'estimated':
      return item.confidence === 'estimated';
    case 'by_owner':
      return item.byOwner;
    case 'priced':
      return !item.byOwner && item.unitRateAED > 0;
    case 'all':
    default:
      return true;
  }
}

/**
 * Converts approved draft items into project TakeoffMeasurement[] records ready for commit.
 * Never mutates input; respects byOwner = 0.00 AED.
 */
export function mapApprovedDraftToMeasurements(args: {
  draftItems: PdfBoqDraftItem[];
  sheetId?: string;
  rateLibrary?: RateLibraryItem[];
}): TakeoffMeasurement[] {
  const targetSheetId = args.sheetId || 'pdf-boq-extract';
  const colorByCategory: Record<string, string> = {
    excavation: '#f59e0b',
    concrete: '#38bdf8',
    steel: '#6366f1',
    masonry: '#fb923c',
    plastering: '#94a3b8',
    waterproofing: '#0ea5e9',
    flooring: '#10b981',
    painting: '#ec4899',
    ceilings: '#a855f7',
    doors_windows: '#14b8a6',
    electrical: '#eab308',
    plumbing_hvac: '#22d3ee',
  };

  return args.draftItems
    .filter((item) => item.approved && (item.quantity > 0 || item.byOwner))
    .map((item) => {
      const cat = BOQ_CATALOG_BY_CODE.get(item.code);
      const effectiveRate = item.byOwner ? 0 : item.unitRateAED;
      const qty = Number(item.quantity.toFixed(2));
      const total = Number((qty * effectiveRate).toFixed(2));
      const sourceSummary = item.sources
        .map((s) => `${s.fileName} (${s.pageOrSchedule})`)
        .join(' | ');
      const psNote = item.psReferenceAED ? `P.S ${item.psReferenceAED} AED · ` : '';
      const ownerNote = item.byOwner ? 'توريد على المالك (by owner) · ' : '';

      const takeoffCategory = cat?.takeoffCategory || 'concrete';
      const takeoffUnit = cat?.takeoffUnit || 'unit';

      return {
        id: `pdf-boq-${item.code.replace(/\./g, '-')}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        sheetId: targetSheetId,
        pageNumber: 1,
        label: `[${item.code}] ${item.nameAr}`,
        labelEn: `[${item.code}] ${item.nameEn}`,
        tool: item.unit === 'm3' ? 'volume' : item.unit === 'm2' ? 'area' : item.unit === 'L.M.' || item.unit === 'R.M.' ? 'linear' : 'count',
        category: takeoffCategory,
        points: [],
        multiplier: 1,
        unit: takeoffUnit,
        rawValue: qty,
        finalQuantity: qty,
        rateItemId: `BOQ-${item.code}`,
        unitRateAED: effectiveRate,
        totalCostAED: total,
        color: colorByCategory[takeoffCategory] || '#00F0FF',
        notes: `${ownerNote}${psNote}الوحدة الأصلية: ${item.unit}${sourceSummary ? ` · المصدر: ${sourceSummary}` : ''}`,
      };
    });
}

/**
 * Secondary local DXF geometry parser extracting quantities into standardized 16-category BOQ codes.
 */
export function parseDxfToBoqItems(args: {
  dxfText: string;
  fileName: string;
  discipline: DrawingDiscipline;
}): {
  items: RawExtractedItemInput[];
  warnings: string[];
} {
  const lines = args.dxfText.split(/\r?\n/);
  interface LayerMetrics {
    lineLength: number;
    polyArea: number;
    polyLength: number;
    count: number;
  }
  const byLayer = new Map<string, LayerMetrics>();
  const ensureLayer = (name: string): LayerMetrics => {
    const k = name.toUpperCase();
    const existing = byLayer.get(k);
    if (existing) return existing;
    const init = { lineLength: 0, polyArea: 0, polyLength: 0, count: 0 };
    byLayer.set(k, init);
    return init;
  };

  let i = 0;
  while (i < lines.length - 1) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();
    if (code === '0' && (val === 'LINE' || val === 'LWPOLYLINE' || val === 'CIRCLE' || val === 'INSERT')) {
      const entityType = val;
      let layer = '0';
      let x1 = 0;
      let y1 = 0;
      let x2 = 0;
      let y2 = 0;
      let closed = false;
      const verts: { x: number; y: number }[] = [];
      let curX: number | null = null;

      i += 2;
      while (i < lines.length - 1) {
        const ec = lines[i].trim();
        const ev = lines[i + 1].trim();
        if (ec === '0') break;
        if (ec === '8' && ev) layer = ev;
        else if (ec === '10') {
          const n = Number(ev);
          if (Number.isFinite(n)) {
            if (entityType === 'LWPOLYLINE') curX = n;
            else x1 = n;
          }
        } else if (ec === '20') {
          const n = Number(ev);
          if (Number.isFinite(n)) {
            if (entityType === 'LWPOLYLINE' && curX !== null) {
              verts.push({ x: curX, y: n });
              curX = null;
            } else {
              y1 = n;
            }
          }
        } else if (ec === '11') {
          const n = Number(ev);
          if (Number.isFinite(n)) x2 = n;
        } else if (ec === '21') {
          const n = Number(ev);
          if (Number.isFinite(n)) y2 = n;
        } else if (ec === '70') {
          closed = (Number(ev) & 1) === 1;
        }
        i += 2;
      }

      const m = ensureLayer(layer);
      if (entityType === 'LINE') {
        m.lineLength += Math.hypot(x2 - x1, y2 - y1);
      } else if (entityType === 'LWPOLYLINE' && verts.length >= 2) {
        let len = 0;
        for (let k = 0; k < verts.length - 1; k++) {
          len += Math.hypot(verts[k + 1].x - verts[k].x, verts[k + 1].y - verts[k].y);
        }
        if (closed && verts.length >= 3) {
          len += Math.hypot(verts[0].x - verts[verts.length - 1].x, verts[0].y - verts[verts.length - 1].y);
          let areaSum = 0;
          for (let k = 0; k < verts.length; k++) {
            const nxt = verts[(k + 1) % verts.length];
            areaSum += verts[k].x * nxt.y - nxt.x * verts[k].y;
          }
          m.polyArea += 0.5 * Math.abs(areaSum);
        }
        m.polyLength += len;
      } else if (entityType === 'CIRCLE' || entityType === 'INSERT') {
        m.count += 1;
      }
      continue;
    }
    i += 2;
  }

  // Detect probable DXF units: if avg dimensions > 250, assume millimeters -> meters (divide by 1000)
  let maxSingleLen = 0;
  for (const m of byLayer.values()) {
    if (m.lineLength > maxSingleLen) maxSingleLen = m.lineLength;
    if (m.polyLength > maxSingleLen) maxSingleLen = m.polyLength;
  }
  const unitScale = maxSingleLen > 2000 ? 0.001 : maxSingleLen > 200 ? 0.01 : 1;

  const items: RawExtractedItemInput[] = [];
  const layerKeywords: {
    pattern: RegExp;
    code: string;
    mode: 'area' | 'length' | 'count' | 'volume_area';
  }[] = [
    { pattern: /BOUNDARY|FENCE|COMPOUND|WALL_EXT_SITE|SUR/i, code: '16.6', mode: 'length' },
    { pattern: /WALL_EXT|EXT_WALL|THERMAL/i, code: '6.1', mode: 'length' },
    { pattern: /WALL_INT|PARTITION/i, code: '6.3', mode: 'length' },
    { pattern: /WALL|BLOCK|MASON/i, code: '6.2', mode: 'length' },
    { pattern: /FOOTING|FOUND|PAD/i, code: '4.3', mode: 'volume_area' },
    { pattern: /SLAB|ROOF_SLAB|FLOOR_RCC/i, code: '5.3', mode: 'volume_area' },
    { pattern: /COL|COLUMN/i, code: '5.1', mode: 'count' },
    { pattern: /BEAM|TIE/i, code: '4.6', mode: 'length' },
    { pattern: /DOOR|A-DOOR/i, code: '10.3', mode: 'count' },
    { pattern: /WIN|GLAZ|ALUM/i, code: '9.1', mode: 'length' },
    { pattern: /MANHOLE|MH|PLUMB|DRAIN/i, code: '13.4', mode: 'count' },
    { pattern: /TILE|PORCELAIN|FINISH|FLOOR/i, code: '7.2.4', mode: 'area' },
    { pattern: /INTERLOCK|PAV/i, code: '16.1', mode: 'area' },
  ];

  for (const [layerName, m] of byLayer.entries()) {
    for (const rule of layerKeywords) {
      if (!rule.pattern.test(layerName)) continue;
      let qty = 0;
      let areaVal: number | undefined;
      let needsDims = false;
      if (rule.mode === 'area') {
        qty = Number((m.polyArea * unitScale * unitScale).toFixed(2));
      } else if (rule.mode === 'length') {
        qty = Number(((m.lineLength + m.polyLength) * unitScale).toFixed(2));
        // For wall lengths converted to m2 (assumed 3.0m height)
        if (['6.1', '6.2', '6.3'].includes(rule.code)) {
          qty = Number((qty * 3.0).toFixed(2));
        }
      } else if (rule.mode === 'count') {
        qty = m.count > 0 ? m.count : 1;
      } else if (rule.mode === 'volume_area') {
        areaVal = Number((m.polyArea * unitScale * unitScale).toFixed(2));
        qty = areaVal > 0 ? Number((areaVal * 0.22).toFixed(2)) : 0;
        needsDims = true;
      }

      if (qty > 0 || areaVal) {
        items.push({
          catalogCode: rule.code,
          quantity: qty,
          confidence: 'estimated',
          pageOrSchedule: `DXF Layer: ${layerName}`,
          dimensionNote: `Extracted from ${args.fileName} (${layerName})`,
          needsVolumeDimensions: needsDims,
          extractedAreaM2: areaVal,
        });
      }
      break;
    }
  }

  const warnings: string[] = [
    items.length > 0
      ? `تمت قراءة ${byLayer.size} طبقة CAD من ملف DXF (${args.fileName}) ومعامل التحويل التقديري (${unitScale}).`
      : `لم يتم العثور على أسماء طبقات قياسية مطابقة في ملف DXF (${args.fileName}).`,
  ];

  return { items, warnings };
}
