import {
  CategoryBoqBreakdown,
  RateLibraryItem,
  TakeoffCategory,
  TakeoffMeasurement,
  TakeoffPoint,
  TakeoffProjectSummary,
  TakeoffTool,
  TakeoffUnit,
} from '../types/bunyan';

/**
 * Gauss's Shoelace formula for polygon area in square meters.
 */
export function computePolygonAreaM2(points: TakeoffPoint[], ppm: number): number {
  if (points.length < 3 || ppm <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    sum += curr.x * next.y - next.x * curr.y;
  }
  return (0.5 * Math.abs(sum)) / (ppm * ppm);
}

/**
 * Euclidean polyline length in meters.
 */
export function computePolylineLengthM(
  points: TakeoffPoint[],
  ppm: number,
  closed = false
): number {
  if (points.length < 2 || ppm <= 0) return 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    total += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  if (closed && points.length >= 3) {
    total += Math.hypot(
      points[0].x - points[points.length - 1].x,
      points[0].y - points[points.length - 1].y
    );
  }
  return total / ppm;
}

export function getDefaultUnitForTool(tool: TakeoffTool, heightOrDepth?: number): TakeoffUnit {
  if (tool === 'count') return 'unit';
  if (tool === 'volume') return 'm3';
  if ((tool === 'linear' || tool === 'polyline' || tool === 'perimeter') && heightOrDepth && heightOrDepth > 0) {
    return 'm2';
  }
  if (tool === 'linear' || tool === 'polyline' || tool === 'perimeter') return 'm';
  return 'm2';
}

export function calculateTakeoffValues(
  tool: TakeoffTool,
  points: TakeoffPoint[],
  ppm: number,
  heightOrDepth?: number,
  multiplier = 1
): { rawValue: number; finalQuantity: number; unit: TakeoffUnit } {
  const safeMult = Number.isFinite(multiplier) && multiplier !== 0 ? multiplier : 1;
  const h = heightOrDepth && heightOrDepth > 0 ? heightOrDepth : 0;

  switch (tool) {
    case 'linear':
    case 'polyline': {
      const lengthM = computePolylineLengthM(points, ppm, false);
      const rawValue = Number(lengthM.toFixed(3));
      const finalQuantity = h > 0 ? Number((lengthM * h * safeMult).toFixed(3)) : Number((lengthM * safeMult).toFixed(3));
      return { rawValue, finalQuantity, unit: h > 0 ? 'm2' : 'm' };
    }
    case 'perimeter': {
      const perimM = computePolylineLengthM(points, ppm, true);
      const rawValue = Number(perimM.toFixed(3));
      const finalQuantity = h > 0 ? Number((perimM * h * safeMult).toFixed(3)) : Number((perimM * safeMult).toFixed(3));
      return { rawValue, finalQuantity, unit: h > 0 ? 'm2' : 'm' };
    }
    case 'area':
    case 'polygon':
    case 'rectangle': {
      const areaM2 = computePolygonAreaM2(points, ppm);
      const rawValue = Number(areaM2.toFixed(3));
      const finalQuantity = Number((areaM2 * safeMult).toFixed(3));
      return { rawValue, finalQuantity, unit: 'm2' };
    }
    case 'volume': {
      const areaM2 = computePolygonAreaM2(points, ppm);
      const depth = h > 0 ? h : 1;
      const rawValue = Number(areaM2.toFixed(3));
      const finalQuantity = Number((areaM2 * depth * safeMult).toFixed(3));
      return { rawValue, finalQuantity, unit: 'm3' };
    }
    case 'deduction': {
      const areaM2 = computePolygonAreaM2(points, ppm);
      const rawValue = -Number(areaM2.toFixed(3));
      const finalQuantity = -Number((areaM2 * safeMult).toFixed(3));
      return { rawValue, finalQuantity, unit: 'm2' };
    }
    case 'count': {
      const cnt = points.length;
      return {
        rawValue: cnt,
        finalQuantity: Number((cnt * safeMult).toFixed(2)),
        unit: 'unit',
      };
    }
    default:
      return { rawValue: 0, finalQuantity: 0, unit: 'm2' };
  }
}

export function computeTakeoffProjectSummary(
  measurements: TakeoffMeasurement[],
  rateLibrary: RateLibraryItem[],
  overheadPercentage = 8,
  profitPercentage = 10,
  vatPercentage = 5
): TakeoffProjectSummary {
  const rateMap = new Map(rateLibrary.map((r) => [r.id, r]));
  const catMap = new Map<TakeoffCategory, CategoryBoqBreakdown>();

  let subtotalAED = 0;

  for (const m of measurements) {
    const rateItem = rateMap.get(m.rateItemId);
    const rate = rateItem ? rateItem.rateAED : m.unitRateAED;
    const cost = m.finalQuantity * rate;
    subtotalAED += cost;

    const existing = catMap.get(m.category);
    if (existing) {
      existing.measurementCount += 1;
      existing.totalQuantity += m.finalQuantity;
      existing.subtotalAED += cost;
    } else {
      catMap.set(m.category, {
        category: m.category,
        measurementCount: 1,
        totalQuantity: m.finalQuantity,
        subtotalAED: cost,
      });
    }
  }

  const overheadAED = subtotalAED * (overheadPercentage / 100);
  const profitAED = subtotalAED * (profitPercentage / 100);
  const netBeforeVatAED = subtotalAED + overheadAED + profitAED;
  const vatAED = netBeforeVatAED * (vatPercentage / 100);
  const grandTotalAED = netBeforeVatAED + vatAED;

  return {
    subtotalAED: Number(subtotalAED.toFixed(2)),
    overheadPercentage,
    overheadAED: Number(overheadAED.toFixed(2)),
    profitPercentage,
    profitAED: Number(profitAED.toFixed(2)),
    netBeforeVatAED: Number(netBeforeVatAED.toFixed(2)),
    vatPercentage,
    vatAED: Number(vatAED.toFixed(2)),
    grandTotalAED: Number(grandTotalAED.toFixed(2)),
    categoryBreakdown: Array.from(catMap.values()),
  };
}
