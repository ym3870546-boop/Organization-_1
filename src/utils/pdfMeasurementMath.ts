import { TakeoffPoint } from '../types/bunyan';

// 72 DPI PDF standard: 1 inch = 25.4mm = 72pt => 1m = 2834.64567pt; at 1:100 => 28.3465 pt/m
export const DEFAULT_POINTS_PER_METER = 28.3465;

export interface ScalePreset {
  label: string;
  ratio: number;
  pointsPerMeter: number;
}

export const SCALE_PRESETS: ScalePreset[] = [
  { label: '1:20', ratio: 20, pointsPerMeter: 141.7323 },
  { label: '1:50', ratio: 50, pointsPerMeter: 56.6929 },
  { label: '1:100', ratio: 100, pointsPerMeter: 28.3465 },
  { label: '1:200', ratio: 200, pointsPerMeter: 14.1732 },
  { label: '1:500', ratio: 500, pointsPerMeter: 5.6693 },
];

export type PdfRotation = 0 | 90 | 180 | 270;

/**
 * Converts an immutable native 72-DPI PDF point (bottom-left or unrotated page space)
 * into rotated page coordinate space.
 */
export function nativePdfPointToRotated(
  pt: TakeoffPoint,
  pageWidth: number,
  pageHeight: number,
  rotation: PdfRotation
): TakeoffPoint {
  switch (rotation) {
    case 90:
      return { x: pageHeight - pt.y, y: pt.x };
    case 180:
      return { x: pageWidth - pt.x, y: pageHeight - pt.y };
    case 270:
      return { x: pt.y, y: pageWidth - pt.x };
    case 0:
    default:
      return { x: pt.x, y: pt.y };
  }
}

/**
 * Inverse transform: converts a point in rotated display space back to immutable native PDF points.
 */
export function rotatedPointToNativePdf(
  pt: TakeoffPoint,
  pageWidth: number,
  pageHeight: number,
  rotation: PdfRotation
): TakeoffPoint {
  switch (rotation) {
    case 90:
      return { x: pt.y, y: pageHeight - pt.x };
    case 180:
      return { x: pageWidth - pt.x, y: pageHeight - pt.y };
    case 270:
      return { x: pageWidth - pt.y, y: pt.x };
    case 0:
    default:
      return { x: pt.x, y: pt.y };
  }
}

/**
 * Maps an immutable native PDF point (accounting for MediaBox/CropBox origin, UserUnit, and inverted Y-axis)
 * to screen/canvas viewport pixels using a 6-element PDF.js affine transform [a, b, c, d, e, f].
 */
export function pdfPointToViewportWithMediaBox(
  pt: TakeoffPoint,
  viewportTransform: [number, number, number, number, number, number],
  mediaBox: [number, number, number, number] = [0, 0, 841.89, 595.28],
  userUnit = 1
): TakeoffPoint {
  const [minX, minY, , maxY] = mediaBox;
  // Convert top-down immutable drawing point into PDF bottom-up user space relative to MediaBox
  const pdfX = minX + pt.x / userUnit;
  const pdfY = maxY - pt.y / userUnit;
  const [a, b, c, d, e, f] = viewportTransform;
  // Standard PDF.js viewport transform already flips Y relative to Crop/MediaBox
  void minY;
  return {
    x: a * pdfX + c * pdfY + e,
    y: b * pdfX + d * pdfY + f,
  };
}

/**
 * Maps a screen/canvas viewport pixel coordinate back into immutable native 72-DPI PDF points
 * via exact 2x2 affine matrix inversion, supporting MediaBox origins and UserUnit scaling.
 */
export function viewportPointToPdfWithMediaBox(
  viewportPt: TakeoffPoint,
  viewportTransform: [number, number, number, number, number, number],
  mediaBox: [number, number, number, number] = [0, 0, 841.89, 595.28],
  userUnit = 1
): TakeoffPoint {
  const [a, b, c, d, e, f] = viewportTransform;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-9) {
    return { x: viewportPt.x, y: viewportPt.y };
  }
  const dx = viewportPt.x - e;
  const dy = viewportPt.y - f;
  const pdfX = (d * dx - c * dy) / det;
  const pdfY = (-b * dx + a * dy) / det;
  const [minX, , , maxY] = mediaBox;
  return {
    x: (pdfX - minX) * userUnit,
    y: (maxY - pdfY) * userUnit,
  };
}

export function distanceInPdfPoints(p1: TakeoffPoint, p2: TakeoffPoint): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.hypot(dx, dy);
}

export function calibratePointsPerMeter(
  p1: TakeoffPoint,
  p2: TakeoffPoint,
  knownMeters: number
): number {
  if (knownMeters <= 0) return DEFAULT_POINTS_PER_METER;
  const dist = distanceInPdfPoints(p1, p2);
  if (dist <= 0.001) return DEFAULT_POINTS_PER_METER;
  return Number((dist / knownMeters).toFixed(4));
}
