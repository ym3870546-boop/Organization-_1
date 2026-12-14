import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  FileText,
  FileUp,
  RotateCw,
  Ruler,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CATEGORY_LABELS, formatNum } from '../i18n/translations';
import { storeChunkedFile } from '../services/chunkedStorage';
import {
  Language,
  RateLibraryItem,
  TakeoffCategory,
  TakeoffMeasurement,
  TakeoffPoint,
  TakeoffSheet,
  TakeoffTool,
} from '../types/bunyan';
import {
  calibratePointsPerMeter,
  DEFAULT_POINTS_PER_METER,
  distanceInPdfPoints,
  nativePdfPointToRotated,
  PdfRotation,
  pdfPointToViewportWithMediaBox,
  rotatedPointToNativePdf,
  viewportPointToPdfWithMediaBox,
} from '../utils/pdfMeasurementMath';
import { configurePdfWorker, pdfjsLib } from '../utils/pdfWorkerConfig';
import { generateSampleEngineeringPdf } from '../utils/samplePdfGenerator';
import { calculateTakeoffValues } from '../utils/takeoffCalculations';
import { PdfCanvasSheet } from './PdfCanvasSheet';
import { PdfPageRenderer, PdfPageViewportInfo } from './PdfPageRenderer';
import { PdfScaleModal } from './PdfScaleModal';
import { PdfThumbnailSidebar } from './PdfThumbnailSidebar';

interface EngineeringPdfViewerProps {
  lang: Language;
  projectId: string;
  sheets: TakeoffSheet[];
  activeSheetId: string;
  onSelectSheet: (id: string) => void;
  onUpdateSheets: (sheets: TakeoffSheet[]) => void;
  measurements: TakeoffMeasurement[];
  activeTool: TakeoffTool;
  activeCategory: TakeoffCategory;
  activeRateItem: RateLibraryItem;
  heightOrDepth: number;
  multiplier: number;
  selectedMeasurementId: string | null;
  onSelectMeasurement: (id: string | null) => void;
  onAddMeasurement: (m: TakeoffMeasurement) => void;
  onToolChange: (tool: TakeoffTool) => void;
}

export const EngineeringPdfViewer: React.FC<EngineeringPdfViewerProps> = ({
  lang,
  projectId,
  sheets,
  activeSheetId,
  onSelectSheet,
  onUpdateSheets,
  measurements,
  activeTool,
  activeCategory,
  activeRateItem,
  heightOrDepth,
  multiplier,
  selectedMeasurementId,
  onSelectMeasurement,
  onAddMeasurement,
  onToolChange,
}) => {
  const isAr = lang === 'ar';
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState(0.85);
  const [rotation, setRotation] = useState<PdfRotation>(0);
  const [draftPoints, setDraftPoints] = useState<TakeoffPoint[]>([]);
  const [hoverPoint, setHoverPoint] = useState<TakeoffPoint | null>(null);
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [calibrationPts, setCalibrationPts] = useState<[TakeoffPoint, TakeoffPoint] | null>(null);

  // Real PDF.js Document State
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [activePdfPage, setActivePdfPage] = useState(1);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfPpm, setPdfPpm] = useState<number>(DEFAULT_POINTS_PER_METER);
  const [pdfScaleLabel, setPdfScaleLabel] = useState('1:100');
  const [viewportInfo, setViewportInfo] = useState<PdfPageViewportInfo | null>(null);

  // Panning state
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) || sheets[0],
    [sheets, activeSheetId]
  );

  useEffect(() => {
    configurePdfWorker();
  }, []);

  const currentPpm = pdfDoc ? pdfPpm : activeSheet?.pixelsPerMeter || 40;
  const currentScaleLabel = pdfDoc ? pdfScaleLabel : activeSheet?.scaleLabel || '1:100';

  const visibleMeasurements = useMemo(() => {
    if (pdfDoc) {
      return measurements.filter(
        (m) => m.sheetId === 'uploaded-pdf' && m.pageNumber === activePdfPage
      );
    }
    return measurements.filter((m) => m.sheetId === activeSheet?.id);
  }, [measurements, pdfDoc, activePdfPage, activeSheet]);

  const toCanvasDisplayPoint = (nativePt: TakeoffPoint): TakeoffPoint => {
    if (pdfDoc && viewportInfo) {
      return pdfPointToViewportWithMediaBox(
        nativePt,
        viewportInfo.transform,
        viewportInfo.mediaBox,
        viewportInfo.userUnit
      );
    }
    const w = activeSheet?.width || 1000;
    const h = activeSheet?.height || 760;
    const rotPt = nativePdfPointToRotated(nativePt, w, h, rotation);
    return { x: rotPt.x * zoom, y: rotPt.y * zoom };
  };

  const toImmutableBasePoint = (viewportX: number, viewportY: number): TakeoffPoint => {
    if (pdfDoc && viewportInfo) {
      return viewportPointToPdfWithMediaBox(
        { x: viewportX, y: viewportY },
        viewportInfo.transform,
        viewportInfo.mediaBox,
        viewportInfo.userUnit
      );
    }
    const w = activeSheet?.width || 1000;
    const h = activeSheet?.height || 760;
    const unscaled = { x: viewportX / zoom, y: viewportY / zoom };
    return rotatedPointToNativePdf(unscaled, w, h, rotation);
  };

  const commitMeasurement = (pts: TakeoffPoint[], toolOverride?: TakeoffTool) => {
    const usedTool = toolOverride || activeTool;
    if (usedTool === 'calibrate' && pts.length >= 2) {
      setCalibrationPts([pts[0], pts[1]]);
      setDraftPoints([]);
      setScaleModalOpen(true);
      return;
    }

    const { rawValue, finalQuantity, unit } = calculateTakeoffValues(
      usedTool,
      pts,
      currentPpm,
      heightOrDepth,
      multiplier
    );

    const catColor = CATEGORY_LABELS[activeCategory]?.color || '#D97706';
    const newMeas: TakeoffMeasurement = {
      id: `tm-${Date.now()}`,
      sheetId: pdfDoc ? 'uploaded-pdf' : activeSheet.id,
      pageNumber: pdfDoc ? activePdfPage : activeSheet.pageNumber,
      label: `${CATEGORY_LABELS[activeCategory].ar} (${activeRateItem.code})`,
      labelEn: `${CATEGORY_LABELS[activeCategory].en} (${activeRateItem.code})`,
      tool: usedTool,
      category: activeCategory,
      points: pts,
      heightOrDepth: heightOrDepth > 0 ? heightOrDepth : undefined,
      multiplier,
      unit,
      rawValue,
      finalQuantity,
      rateItemId: activeRateItem.id,
      unitRateAED: activeRateItem.rateAED,
      totalCostAED: Number((finalQuantity * activeRateItem.rateAED).toFixed(2)),
      color: usedTool === 'deduction' ? '#EF4444' : catColor,
    };

    onAddMeasurement(newMeas);
    setDraftPoints([]);
    setHoverPoint(null);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'pan' || e.button === 1) {
      const container = scrollContainerRef.current;
      if (!container) return;
      setIsPanning(true);
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
      };
      return;
    }

    if (activeTool === 'select') {
      onSelectMeasurement(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const vy = e.clientY - rect.top;
    const basePt = toImmutableBasePoint(vx, vy);

    if (activeTool === 'count') {
      // Single click adds or accumulates count points; double click or Finish button commits
      setDraftPoints((prev) => [...prev, basePt]);
      return;
    }

    if (activeTool === 'linear' || activeTool === 'calibrate') {
      if (draftPoints.length === 0) {
        setDraftPoints([basePt]);
      } else {
        commitMeasurement([draftPoints[0], basePt]);
      }
      return;
    }

    if (activeTool === 'rectangle') {
      if (draftPoints.length === 0) {
        setDraftPoints([basePt]);
      } else {
        const p0 = draftPoints[0];
        const rectPts: TakeoffPoint[] = [
          p0,
          { x: basePt.x, y: p0.y },
          basePt,
          { x: p0.x, y: basePt.y },
        ];
        commitMeasurement(rectPts);
      }
      return;
    }

    // Polygon / Polyline / Area / Perimeter / Volume / Deduction
    setDraftPoints((prev) => [...prev, basePt]);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isPanning && panStartRef.current && scrollContainerRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      scrollContainerRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
      scrollContainerRef.current.scrollTop = panStartRef.current.scrollTop - dy;
      return;
    }
    if (draftPoints.length > 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      setHoverPoint(toImmutableBasePoint(e.clientX - rect.left, e.clientY - rect.top));
    }
  };

  const handleSvgPointerUp = () => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
    }
  };

  const handleFinishDraft = () => {
    if (activeTool === 'count' && draftPoints.length >= 1) {
      commitMeasurement(draftPoints);
    } else if (
      (activeTool === 'polyline' || activeTool === 'linear') &&
      draftPoints.length >= 2
    ) {
      commitMeasurement(draftPoints);
    } else if (draftPoints.length >= 3) {
      commitMeasurement(draftPoints);
    }
  };

  const handleLoadSampleVectorPdf = async () => {
    configurePdfWorker();
    const bytes = generateSampleEngineeringPdf();
    const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
    setPdfDoc(doc);
    setActivePdfPage(1);
    setPdfFileName('Sharjah_Villa_A3_Vector_Set.pdf');
    setPdfPpm(DEFAULT_POINTS_PER_METER);
    setPdfScaleLabel('1:100');
    setDraftPoints([]);
  };

  const handleUploadPdfOrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    configurePdfWorker();

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const buf = await file.arrayBuffer();
      void storeChunkedFile(projectId, file);
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      setPdfDoc(doc);
      setActivePdfPage(1);
      setPdfFileName(file.name);
      setPdfPpm(DEFAULT_POINTS_PER_METER);
      setPdfScaleLabel('1:100');
      setDraftPoints([]);
    } else if (file.type.startsWith('image/')) {
      const { manifest, dataUrl } = await storeChunkedFile(projectId, file);
      const img = new Image();
      img.onload = () => {
        const newSheet: TakeoffSheet = {
          id: `sheet-img-${Date.now()}`,
          code: `IMG-${sheets.length + 1}`,
          title: file.name,
          titleEn: file.name,
          discipline: 'architectural',
          sourceKind: 'image',
          width: img.naturalWidth || 1000,
          height: img.naturalHeight || 760,
          pixelsPerMeter: 40,
          scaleLabel: '1:100',
          calibrated: false,
          pageNumber: 1,
          rotation: 0,
          imageDataUrl: dataUrl,
          manifestId: manifest.id,
        };
        setPdfDoc(null);
        onUpdateSheets([...sheets, newSheet]);
        onSelectSheet(newSheet.id);
      };
      img.src = dataUrl;
    }
    e.target.value = '';
  };

  const canvasW = pdfDoc && viewportInfo
    ? viewportInfo.width
    : ((rotation === 90 || rotation === 270 ? activeSheet?.height : activeSheet?.width) || 1000) * zoom;
  const canvasH = pdfDoc && viewportInfo
    ? viewportInfo.height
    : ((rotation === 90 || rotation === 270 ? activeSheet?.width : activeSheet?.height) || 760) * zoom;

  const calDist = calibrationPts
    ? distanceInPdfPoints(calibrationPts[0], calibrationPts[1])
    : null;

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* PDF / Blueprint Viewport Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl holo-card">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#00F0FF] to-[#1677FF] text-[#050B18] text-xs font-bold shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>{isAr ? 'رفع مخطط PDF / صورة' : 'Upload PDF / Image'}</span>
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            accept=".pdf,image/*"
            onChange={handleUploadPdfOrImage}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleLoadSampleVectorPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-cyan-500/25 hover:border-cyan-400 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-cyan-500" />
            <span>{isAr ? 'فتح ملف PDF هندسي متعدد الصفحات' : 'Open Multi-Page Vector PDF'}</span>
          </button>

          {pdfDoc && (
            <button
              type="button"
              onClick={() => setPdfDoc(null)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {isAr ? 'العودة للوحات SVG' : 'Back to SVG Sheets'}
            </button>
          )}
        </div>

        {/* Zoom, Rotation & Scale Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScaleModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-cyan-500/30 hover:border-cyan-400 text-xs font-mono font-semibold text-cyan-700 dark:text-[#00F0FF] transition-colors"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>{currentScaleLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-cyan-500/20 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono w-12 text-center text-slate-700 dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-cyan-500/20 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setRotation((r) => (((r + 90) % 360) as PdfRotation))
            }
            className="p-1.5 rounded-lg border border-slate-200 dark:border-cyan-500/20 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80"
            title="Rotate 90°"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Draft Drawing Action Banner */}
      {draftPoints.length > 0 && (
        <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-xs shadow-lg shadow-cyan-500/20">
          <span className="font-medium">
            {isAr
              ? `جاري الرسم (${activeTool}) — ${draftPoints.length} نقاط محددة`
              : `Drawing (${activeTool}) — ${draftPoints.length} points placed`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFinishDraft}
              className="px-3 py-1 rounded-lg bg-white text-[#050B18] font-bold hover:brightness-95"
            >
              {isAr ? 'إنهاء وحفظ القياس' : 'Complete & Save'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftPoints([]);
                setHoverPoint(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-950/30 hover:bg-slate-950/50 text-white"
            >
              {isAr ? 'إلغاء' : 'Clear'}
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Thumbnail Sidebar + Scrollable Drawing Canvas */}
      <div className="flex gap-3 flex-1 min-h-[540px]">
        <PdfThumbnailSidebar
          lang={lang}
          sheets={sheets}
          activeSheetId={activeSheet?.id || ''}
          onSelectSheet={(id) => {
            setPdfDoc(null);
            onSelectSheet(id);
            setDraftPoints([]);
          }}
          pdfDoc={pdfDoc}
          activePdfPage={activePdfPage}
          onSelectPdfPage={(p) => {
            setActivePdfPage(p);
            setDraftPoints([]);
          }}
        />

        <div
          ref={scrollContainerRef}
          className="flex-1 rounded-xl bg-slate-200 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 overflow-auto p-6 flex items-start justify-center relative"
        >
          <div className="relative inline-block" style={{ width: canvasW, height: canvasH }}>
            {pdfDoc ? (
              <PdfPageRenderer
                pdfDoc={pdfDoc}
                pageNumber={activePdfPage}
                zoom={zoom}
                rotation={rotation}
                onViewportReady={setViewportInfo}
              />
            ) : activeSheet ? (
              <div
                style={{
                  transform:
                    rotation !== 0
                      ? `rotate(${rotation}deg)`
                      : undefined,
                  transformOrigin: 'center center',
                }}
              >
                <PdfCanvasSheet sheet={activeSheet} zoom={zoom} />
              </div>
            ) : null}

            {/* Interactive SVG Takeoff Measurement Layer */}
            <svg
              width={canvasW}
              height={canvasH}
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onDoubleClick={handleFinishDraft}
              className={`absolute inset-0 z-10 ${
                activeTool === 'pan'
                  ? 'cursor-grab active:cursor-grabbing'
                  : activeTool === 'select'
                    ? 'cursor-default'
                    : 'cursor-crosshair'
              }`}
            >
              {/* Saved Measurements */}
              {visibleMeasurements.map((m) => {
                const dispPts = m.points.map(toCanvasDisplayPoint);
                const isSel = m.id === selectedMeasurementId;
                const strokeW = isSel ? 3.5 : 2.2;

                if (m.tool === 'count') {
                  return (
                    <g
                      key={m.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectMeasurement(m.id);
                      }}
                      className="cursor-pointer"
                    >
                      {dispPts.map((pt, idx) => (
                        <g key={idx}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSel ? 8 : 6}
                            fill={m.color}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <text
                            x={pt.x + 9}
                            y={pt.y - 6}
                            fill="#0F172A"
                            fontSize="10"
                            fontFamily="monospace"
                            fontWeight="bold"
                          >
                            #{idx + 1}
                          </text>
                        </g>
                      ))}
                    </g>
                  );
                }

                if (m.tool === 'linear' || m.tool === 'polyline') {
                  const mid = dispPts[Math.floor(dispPts.length / 2)] || dispPts[0];
                  return (
                    <g
                      key={m.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectMeasurement(m.id);
                      }}
                      className="cursor-pointer"
                    >
                      <polyline
                        points={dispPts.map((p) => `${p.x},${p.y}`).join(' ')}
                        fill="none"
                        stroke={m.color}
                        strokeWidth={strokeW}
                      />
                      {dispPts.map((p, idx) => (
                        <circle key={idx} cx={p.x} cy={p.y} r="3.5" fill={m.color} />
                      ))}
                      {mid && (
                        <rect
                          x={mid.x - 36}
                          y={mid.y - 20}
                          width="72"
                          height="16"
                          rx="3"
                          fill="#0F172A"
                          fillOpacity="0.85"
                        />
                      )}
                      {mid && (
                        <text
                          x={mid.x}
                          y={mid.y - 9}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {formatNum(m.finalQuantity, 1)} {m.unit}
                        </text>
                      )}
                    </g>
                  );
                }

                // Polygon / Area / Rectangle / Volume / Perimeter / Deduction
                const cx =
                  dispPts.reduce((s, p) => s + p.x, 0) / Math.max(1, dispPts.length);
                const cy =
                  dispPts.reduce((s, p) => s + p.y, 0) / Math.max(1, dispPts.length);

                return (
                  <g
                    key={m.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMeasurement(m.id);
                    }}
                    className="cursor-pointer"
                  >
                    <polygon
                      points={dispPts.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill={m.color}
                      fillOpacity={m.tool === 'deduction' ? 0.25 : 0.18}
                      stroke={m.color}
                      strokeWidth={strokeW}
                      strokeDasharray={m.tool === 'deduction' ? '5 3' : undefined}
                    />
                    <rect
                      x={cx - 42}
                      y={cy - 10}
                      width="84"
                      height="18"
                      rx="3"
                      fill="#0F172A"
                      fillOpacity="0.88"
                    />
                    <text
                      x={cx}
                      y={cy + 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {formatNum(m.finalQuantity, 1)} {m.unit}
                    </text>
                  </g>
                );
              })}

              {/* Active Draft Preview */}
              {draftPoints.length > 0 && (
                <g>
                  {activeTool === 'rectangle' && hoverPoint ? (
                    <rect
                      x={Math.min(
                        toCanvasDisplayPoint(draftPoints[0]).x,
                        toCanvasDisplayPoint(hoverPoint).x
                      )}
                      y={Math.min(
                        toCanvasDisplayPoint(draftPoints[0]).y,
                        toCanvasDisplayPoint(hoverPoint).y
                      )}
                      width={Math.abs(
                        toCanvasDisplayPoint(hoverPoint).x -
                          toCanvasDisplayPoint(draftPoints[0]).x
                      )}
                      height={Math.abs(
                        toCanvasDisplayPoint(hoverPoint).y -
                          toCanvasDisplayPoint(draftPoints[0]).y
                      )}
                      fill="rgba(0,240,255,0.16)"
                      stroke="#00F0FF"
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                    />
                  ) : (
                    <polyline
                      points={[...draftPoints, ...(hoverPoint ? [hoverPoint] : [])]
                        .map(toCanvasDisplayPoint)
                        .map((p) => `${p.x},${p.y}`)
                        .join(' ')}
                      fill="none"
                      stroke="#00F0FF"
                      strokeWidth="2.2"
                      strokeDasharray="5 3"
                    />
                  )}
                  {draftPoints.map(toCanvasDisplayPoint).map((p, idx) => (
                    <circle key={idx} cx={p.x} cy={p.y} r="4.5" fill="#00F0FF" stroke="#050B18" strokeWidth="1.5" />
                  ))}
                </g>
              )}
            </svg>
          </div>
        </div>
      </div>

      {pdfFileName && (
        <div className="text-xs font-mono text-slate-500 flex items-center justify-between px-1">
          <span>Active PDF: {pdfFileName} · Page {activePdfPage} / {pdfDoc?.numPages}</span>
          <span>Immutable 72-DPI Scale: {currentPpm.toFixed(4)} pts/m</span>
        </div>
      )}

      <PdfScaleModal
        isOpen={scaleModalOpen}
        onClose={() => setScaleModalOpen(false)}
        lang={lang}
        currentPpm={currentPpm}
        currentScaleLabel={currentScaleLabel}
        calibrationLineDistancePts={calDist}
        onApplyPreset={(ppm, label) => {
          if (pdfDoc) {
            setPdfPpm(ppm);
            setPdfScaleLabel(label);
          } else if (activeSheet) {
            onUpdateSheets(
              sheets.map((s) =>
                s.id === activeSheet.id
                  ? { ...s, pixelsPerMeter: ppm, scaleLabel: label, calibrated: true }
                  : s
              )
            );
          }
          setCalibrationPts(null);
        }}
        onApplyTwoPointCalibration={(knownMeters) => {
          if (!calibrationPts) return;
          const nextPpm = calibratePointsPerMeter(
            calibrationPts[0],
            calibrationPts[1],
            knownMeters
          );
          if (pdfDoc) {
            setPdfPpm(nextPpm);
            setPdfScaleLabel(`Calibrated (${knownMeters}m)`);
          } else if (activeSheet) {
            onUpdateSheets(
              sheets.map((s) =>
                s.id === activeSheet.id
                  ? {
                      ...s,
                      pixelsPerMeter: nextPpm,
                      scaleLabel: `Cal (${knownMeters}m)`,
                      calibrated: true,
                    }
                  : s
              )
            );
          }
          setCalibrationPts(null);
        }}
        onStartTwoPointPick={() => {
          setCalibrationPts(null);
          setDraftPoints([]);
          onToolChange('calibrate');
        }}
      />
    </div>
  );
};
