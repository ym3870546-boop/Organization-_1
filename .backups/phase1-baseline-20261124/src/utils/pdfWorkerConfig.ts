import * as pdfjsLib from 'pdfjs-dist';

let workerConfigured = false;

export function configurePdfWorker(): void {
  if (workerConfigured) return;
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    workerConfigured = true;
  } catch (err) {
    console.warn('Failed to initialize pdf.worker.min.mjs via import.meta.url:', err);
  }
}

export { pdfjsLib };
