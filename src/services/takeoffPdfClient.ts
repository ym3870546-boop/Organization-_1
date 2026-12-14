import type { DrawingDiscipline } from '../data/boqCatalog16';
import type { ExtractedBoqItemDto } from '../modules/takeoff/takeoffPdf.routes';
import { auth } from './firebase';

export interface ExtractPdfApiResponse {
  detectedDisciplines: string[];
  summaryNote: string;
  warnings: string[];
  items: ExtractedBoqItemDto[];
}

export class TakeoffPdfApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: string;

  constructor(code: string, message: string, status: number, details?: string) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function extractQuantitiesFromPdfFile(args: {
  file: File;
  discipline: DrawingDiscipline;
  projectContext?: string;
}): Promise<ExtractPdfApiResponse> {
  const buffer = await args.file.arrayBuffer();
  const pdfBase64 = arrayBufferToBase64(buffer);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Ignore client token fetch error if anonymous/local preview mode
    }
  }

  let res: Response;
  try {
    res = await fetch('/api/takeoff/extract-pdf', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fileName: args.file.name,
        mimeType: 'application/pdf',
        pdfBase64,
        discipline: args.discipline,
        projectContext: args.projectContext,
      }),
    });
  } catch (networkErr) {
    const reason =
      networkErr instanceof Error ? networkErr.message : 'Network connection failed';
    throw new TakeoffPdfApiError(
      'NETWORK_ERROR',
      `تعذر الاتصال بالمسار الخلفي (/api/takeoff/extract-pdf) لقراءة الملف "${args.file.name}": ${reason}`,
      0,
      reason
    );
  }

  const rawBody = await res.text();
  let payload: {
    ok?: boolean;
    data?: ExtractPdfApiResponse;
    error?: { code?: string; status?: number; message?: string; details?: string };
  } | null = null;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    payload = null;
  }

  if (!res.ok || !payload?.ok || !payload.data) {
    const serverStatus = payload?.error?.status || res.status;
    const serverCode = payload?.error?.code || `HTTP_${serverStatus}`;
    const rawFallback = rawBody ? rawBody.slice(0, 220).replace(/\s+/g, ' ').trim() : res.statusText;
    const baseMsg =
      payload?.error?.message ||
      `فشل استخلاص الكميات من الملف "${args.file.name}" (HTTP ${serverStatus}): ${
        rawFallback || 'استجابة غير صالحة من الخادم'
      }`;

    const fullMessage = baseMsg.includes(`HTTP ${serverStatus}`)
      ? baseMsg
      : `${baseMsg} (HTTP ${serverStatus})`;

    throw new TakeoffPdfApiError(
      serverCode,
      fullMessage,
      serverStatus,
      payload?.error?.details
    );
  }

  return payload.data;
}
