import React, { useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfRotation } from '../utils/pdfMeasurementMath';

export interface PdfPageViewportInfo {
  width: number;
  height: number;
  nativeWidth: number;
  nativeHeight: number;
  transform: [number, number, number, number, number, number];
  mediaBox: [number, number, number, number];
  userUnit: number;
}

interface PdfPageRendererProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  rotation: PdfRotation;
  onViewportReady: (info: PdfPageViewportInfo) => void;
}

export const PdfPageRenderer: React.FC<PdfPageRendererProps> = ({
  pdfDoc,
  pageNumber,
  zoom,
  rotation,
  onViewportReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onViewportRef = useRef(onViewportReady);
  onViewportRef.current = onViewportReady;

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function render() {
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1, rotation: 0 });
      const viewport = page.getViewport({ scale: zoom, rotation });
      const canvas = canvasRef.current;
      if (!canvas) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderTask = page.render({
        canvasContext: ctx,
        canvas,
        viewport,
      });

      const viewBox = (page.view as [number, number, number, number]) || [
        0,
        0,
        baseViewport.width,
        baseViewport.height,
      ];

      onViewportRef.current({
        width: viewport.width,
        height: viewport.height,
        nativeWidth: baseViewport.width,
        nativeHeight: baseViewport.height,
        transform: viewport.transform as [number, number, number, number, number, number],
        mediaBox: viewBox,
        userUnit: page.userUnit || 1,
      });

      try {
        await renderTask.promise;
      } catch {
        // Ignore cancelled render task
      }
    }

    void render();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom, rotation]);

  return (
    <canvas
      ref={canvasRef}
      className="block bg-white shadow-lg rounded-sm"
    />
  );
};
