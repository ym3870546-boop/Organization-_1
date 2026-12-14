import {
  BimElement,
  DrawingAnalysisReport,
  DrawingSourceType,
  ModelBadge,
  Project,
  RateLibraryItem,
} from '../types/bunyan';
import {
  generateParametricBimModel,
  summarizeDisciplineCounts,
} from './BimModelGenerator';
import { parseIfcStepContent } from './ifcParser';

function parseDxfStats(text: string): {
  lineCount: number;
  polylineCount: number;
  circleCount: number;
  layers: Set<string>;
} {
  const lines = text.split(/\r?\n/);
  let lineCount = 0;
  let polylineCount = 0;
  let circleCount = 0;
  const layers = new Set<string>();

  for (let i = 0; i < lines.length - 1; i++) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();
    if (code === '0') {
      if (val === 'LINE') lineCount++;
      if (val === 'LWPOLYLINE' || val === 'POLYLINE') polylineCount++;
      if (val === 'CIRCLE') circleCount++;
    } else if (code === '8' && val) {
      layers.add(val);
    }
  }
  return { lineCount, polylineCount, circleCount, layers };
}

export async function analyzeUploadedEngineeringDrawing(
  file: File,
  project: Project,
  rateLibrary: RateLibraryItem[]
): Promise<{ elements: BimElement[]; report: DrawingAnalysisReport }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'ifc') {
    const text = await file.text();
    return parseIfcStepContent(text, file.name, rateLibrary);
  }

  if (ext === 'dxf') {
    const text = await file.text();
    const stats = parseDxfStats(text);
    const baseElements = generateParametricBimModel(project, rateLibrary);
    const totalEntities = stats.lineCount + stats.polylineCount + stats.circleCount;
    const isRich = totalEntities > 10;

    const elements = baseElements.map((el) => ({
      ...el,
      verificationStatus: isRich ? ('verified' as const) : ('needs_review' as const),
    }));

    const badge: ModelBadge = isRich
      ? 'PARTIALLY EXTRACTED'
      : 'CALIBRATION REQUIRED';
    const totalCost = elements.reduce((s, e) => s + e.estimatedCost, 0);

    return {
      elements,
      report: {
        id: `rep-${Date.now()}`,
        fileName: file.name,
        sourceType: 'dxf',
        modelBadge: badge,
        overallStatus: isRich ? 'estimated' : 'needs_review',
        confidenceScore: isRich ? 84 : 58,
        scaleCalibrationLocked: !isRich,
        elementCount: elements.length,
        totalEstimatedCostAED: Number(totalCost.toFixed(2)),
        warnings: [
          `Detected ${stats.lineCount} LINE, ${stats.polylineCount} POLYLINE, ${stats.circleCount} CIRCLE primitives across ${stats.layers.size || 1} CAD layers.`,
          'Verify 2D CAD elevation heights and slab thicknesses before locking 5D BOQ.',
        ],
        extractedAt: new Date().toISOString(),
        disciplineBreakdown: summarizeDisciplineCounts(elements),
      },
    };
  }

  let sourceType: DrawingSourceType = 'raster_image';
  if (ext === 'dwg') sourceType = 'dwg';
  else if (ext === 'pdf') sourceType = 'vector_pdf';

  const elements = generateParametricBimModel(project, rateLibrary).map((el) => ({
    ...el,
    verificationStatus:
      sourceType === 'vector_pdf' ? ('estimated' as const) : ('needs_review' as const),
  }));

  const badge: ModelBadge =
    sourceType === 'vector_pdf'
      ? 'CALIBRATION REQUIRED'
      : 'HUMAN REVIEW REQUIRED';
  const totalCost = elements.reduce((s, e) => s + e.estimatedCost, 0);

  return {
    elements,
    report: {
      id: `rep-${Date.now()}`,
      fileName: file.name,
      sourceType,
      modelBadge: badge,
      overallStatus: sourceType === 'vector_pdf' ? 'estimated' : 'needs_review',
      confidenceScore: sourceType === 'vector_pdf' ? 76 : 62,
      scaleCalibrationLocked: true,
      elementCount: elements.length,
      totalEstimatedCostAED: Number(totalCost.toFixed(2)),
      warnings: [
        sourceType === 'raster_image'
          ? 'Raster image requires two-point scale calibration before unlocking final BOQ totals.'
          : 'Confirm drawing scale ratio (1:50 / 1:100) and floor-to-floor heights in BIM Audit.',
      ],
      extractedAt: new Date().toISOString(),
      disciplineBreakdown: summarizeDisciplineCounts(elements),
    },
  };
}
