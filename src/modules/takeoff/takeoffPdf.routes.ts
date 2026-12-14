import { GoogleGenAI, Type } from '@google/genai';
import express, { type Request, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  BOQ_CATALOG_16,
  BOQ_CATALOG_BY_CODE,
  isCatalogItemAllowedForDiscipline,
  type DrawingDiscipline,
} from '../../data/boqCatalog16.ts';
import { verifyFirebaseIdTokenCrypto, type FirebaseTokenVerifier } from '../../middleware/auth.middleware.ts';

const MAX_PDF_BYTES = 36 * 1024 * 1024; // 36 MB decoded PDF (~48 MB base64 inside 50 MB JSON body)
const DEFAULT_PDF_GEMINI_MODEL = 'gemini-2.5-flash';

const ExtractPdfRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(260),
  mimeType: z.literal('application/pdf'),
  pdfBase64: z.string().min(8),
  discipline: z
    .enum(['auto', 'architectural', 'structural', 'plumbing', 'electrical', 'hvac_cd_gas'])
    .default('auto'),
  projectContext: z.string().trim().max(600).optional(),
});

export interface ExtractedBoqItemDto {
  catalogCode: string;
  quantity: number;
  unit: string;
  confidence: 'confirmed' | 'estimated';
  pageOrSchedule: string;
  dimensionNote?: string;
  needsVolumeDimensions?: boolean;
  extractedAreaM2?: number;
}

export interface PdfExtractionResultDto {
  detectedDisciplines: string[];
  summaryNote: string;
  warnings: string[];
  items: ExtractedBoqItemDto[];
}

export type GeminiPdfExtractorFn = (args: {
  pdfBase64: string;
  fileName: string;
  discipline: DrawingDiscipline;
  projectContext?: string;
  apiKey: string;
}) => Promise<PdfExtractionResultDto>;

export interface CreateTakeoffPdfRouterOptions {
  verifyToken?: FirebaseTokenVerifier;
  extractorFn?: GeminiPdfExtractorFn;
  getApiKey?: () => string | undefined;
}

/**
 * Strips ```json / ``` markdown fences and trims stray text before JSON.parse.
 */
export function cleanJsonCodeFence(raw: string): string {
  let cleaned = String(raw || '').trim();
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (cleaned && !cleaned.startsWith('{') && !cleaned.startsWith('[')) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1).trim();
    }
  }
  return cleaned;
}

/**
 * Extracts real HTTP status code and concrete reason from Gemini SDK / network errors
 * and builds an explicit Arabic error message (never masking failures with generic text).
 */
export function parseGeminiUpstreamError(err: unknown): {
  status: number;
  code: string;
  arabicMessage: string;
  rawReason: string;
} {
  const errObj = err as {
    status?: number;
    statusCode?: number;
    code?: string | number;
    message?: string;
    cause?: { message?: string; code?: string };
    error?: { code?: number; message?: string; status?: string };
  };

  let statusCandidate =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
      ? errObj.statusCode
      : typeof errObj?.error?.code === 'number'
      ? errObj.error.code
      : 0;

  let rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(err || 'خطأ غير متوقع من خادم Gemini');

  // Parse embedded JSON API error payload if SDK serialized it inside err.message
  const embeddedJsonStart = rawMessage.indexOf('{');
  if (embeddedJsonStart !== -1) {
    try {
      const parsedErr = JSON.parse(rawMessage.slice(embeddedJsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsedErr?.error) {
        if (!statusCandidate && typeof parsedErr.error.code === 'number') {
          statusCandidate = parsedErr.error.code;
        }
        if (parsedErr.error.message) {
          rawMessage = parsedErr.error.message;
        }
      }
    } catch {
      // keep rawMessage as-is
    }
  }

  // Fallback regex extraction for "[403]" or "status: 404" in message string
  if (!statusCandidate) {
    const statusMatch = rawMessage.match(/\b(400|401|403|404|413|429|500|502|503|504)\b/);
    if (statusMatch) statusCandidate = Number(statusMatch[1]);
  }

  const httpStatus =
    statusCandidate >= 400 && statusCandidate <= 599 ? statusCandidate : 502;
  const causePart = errObj?.cause?.message ? ` (${errObj.cause.message})` : '';
  const rawReason = `${rawMessage}${causePart}`.trim();

  let hintAr = 'فشل استدعاء نموذج Gemini لتحليل مخطط PDF';
  if (httpStatus === 400) {
    hintAr = 'رفض خادم Gemini الطلب أو صيغة الملف/النموذج غير صالحة';
  } else if (httpStatus === 401 || httpStatus === 403) {
    hintAr = 'مفتاح GEMINI_API_KEY مرفوض أو لا يملك صلاحية الوصول للنموذج';
  } else if (httpStatus === 404) {
    hintAr = 'نموذج Gemini المطلوب غير متاح أو غير مدعوم لهذا المفتاح';
  } else if (httpStatus === 413) {
    hintAr = 'حجم ملف PDF يتجاوز الحد المسموح به لدى Gemini';
  } else if (httpStatus === 429) {
    hintAr = 'تم تجاوز حد الحصة أو معدل الطلبات لمفتاح Gemini (Quota Exceeded)';
  } else if (httpStatus >= 500 && httpStatus !== 502) {
    hintAr = 'عطل مؤقت في خدمة Gemini السحابية';
  }

  return {
    status: httpStatus,
    code: `GEMINI_API_ERROR_${httpStatus}`,
    arabicMessage: `${hintAr} (HTTP ${httpStatus}): ${rawReason}`,
    rawReason,
  };
}

function buildCatalogPromptList(discipline: DrawingDiscipline): string {
  const allowed = BOQ_CATALOG_16.filter((item) =>
    isCatalogItemAllowedForDiscipline(item, discipline)
  );
  return allowed
    .map(
      (item) =>
        `${item.code} | ${item.unit} | ${item.nameEn} / ${item.nameAr}${
          item.isConcreteVolume ? ' [CONCRETE_M3]' : ''
        }${item.defaultByOwner ? ' [BY_OWNER]' : ''}`
    )
    .join('\n');
}

function buildExtractionInstruction(args: {
  discipline: DrawingDiscipline;
  fileName: string;
  projectContext?: string;
}): string {
  const disciplineHintMap: Record<DrawingDiscipline, string> = {
    auto: 'Combined engineering drawing set (inspect ALL pages: Architectural, Structural, Plumbing/Water, Electrical/Telecom, HVAC/Gas/Civil Defense, Site Plan).',
    architectural:
      'Architectural drawings ONLY. Focus strictly on Categories 06 (Block Works excluding 6.4), 07 (Finishing), 08 (Waterproofing), 09 (Aluminum), 10 (Doors/Joinery), 16 (External Works excluding 16.3).',
    structural:
      'Structural drawings ONLY. Focus strictly on Categories 02 (Earth Works), 04 (RCC Substructure), 05 (RCC Superstructure), and Item 6.4 (Lintels).',
    plumbing: 'Plumbing & Water Supply drawings ONLY. Focus strictly on Category 13 (13.1..13.9).',
    electrical: 'Electrical & Telecom drawings ONLY. Focus strictly on Categories 11 and 12.',
    hvac_cd_gas:
      'Civil Defense, HVAC & Gas drawings ONLY. Focus strictly on Categories 14, 15, and Item 16.3 (HASANTAK).',
  };

  return [
    'You are a Senior UAE Quantity Surveyor (QS) extracting quantities from an engineering PDF drawing (digital vector PDF or scanned drawing pages).',
    `File Name: ${args.fileName}`,
    `Discipline Filter: ${disciplineHintMap[args.discipline]}`,
    args.projectContext ? `Project Metadata: ${args.projectContext}` : '',
    '',
    'CRITICAL RULES:',
    '1. Extract ONLY items matching the allowed standardized catalog codes listed below.',
    '2. For every extracted item, cite the exact page number, sheet title, or schedule/table name in `pageOrSchedule` (e.g., "Page 3 · Foundation Schedule S-102").',
    '3. Set `confidence` = "confirmed" ONLY when an explicit dimension, schedule row, count, or quantity table directly states the figure in the PDF.',
    '4. Set `confidence` = "estimated" whenever a quantity is visually estimated from floor plan scale, incomplete annotations, or lump-sum visibility.',
    '5. For [CONCRETE_M3] items (4.2, 4.3, 4.5, 4.6, 4.9, 5.1, 5.2, 5.3, 5.4), if the PDF gives footprint area (m2) without height or slab thickness to compute m3, set `needsVolumeDimensions = true`, provide `extractedAreaM2` (numeric m2), and set initial estimated `quantity` (or 0 if unknown).',
    '6. Never fabricate nonexistent sheets or unrelated items. Return only items clearly evidenced in the PDF.',
    '',
    'ALLOWED STANDARDIZED CATALOG CODES:',
    buildCatalogPromptList(args.discipline),
  ]
    .filter(Boolean)
    .join('\n');
}

async function runGeminiPdfExtraction(args: {
  pdfBase64: string;
  fileName: string;
  discipline: DrawingDiscipline;
  projectContext?: string;
  apiKey: string;
}): Promise<PdfExtractionResultDto> {
  const ai = new GoogleGenAI({
    apiKey: args.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const promptText = buildExtractionInstruction({
    discipline: args.discipline,
    fileName: args.fileName,
    projectContext: args.projectContext,
  });

  const modelName = process.env.GEMINI_PDF_MODEL?.trim() || DEFAULT_PDF_GEMINI_MODEL;

  const response = await ai.models.generateContent({
    model: modelName,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: args.pdfBase64,
          },
        },
        { text: promptText },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedDisciplines: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          summaryNote: { type: Type.STRING },
          warnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                catalogCode: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                confidence: { type: Type.STRING },
                pageOrSchedule: { type: Type.STRING },
                dimensionNote: { type: Type.STRING },
                needsVolumeDimensions: { type: Type.BOOLEAN },
                extractedAreaM2: { type: Type.NUMBER },
              },
              required: ['catalogCode', 'quantity', 'unit', 'confidence', 'pageOrSchedule'],
            },
          },
        },
        required: ['detectedDisciplines', 'summaryNote', 'warnings', 'items'],
      },
    },
  });

  const rawText = response.text || '';
  const cleanedJson = cleanJsonCodeFence(rawText);
  if (!cleanedJson) {
    throw new Error(
      `أعاد نموذج Gemini (${modelName}) استجابة نصية فارغة أثناء تحليل ملف PDF.`
    );
  }

  let parsed: PdfExtractionResultDto;
  try {
    parsed = JSON.parse(cleanedJson) as PdfExtractionResultDto;
  } catch (parseErr) {
    const reason = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
    const preview = cleanedJson.slice(0, 140).replace(/\s+/g, ' ');
    throw new Error(
      `تعذر تحليل مخرجات JSON الصادرة من Gemini (${modelName}): ${reason} — مقتطف: "${preview}"`
    );
  }

  const sanitizedItems: ExtractedBoqItemDto[] = [];
  for (const row of parsed.items || []) {
    const code = String(row.catalogCode || '').trim();
    const cat = BOQ_CATALOG_BY_CODE.get(code);
    if (!cat) continue;
    if (!isCatalogItemAllowedForDiscipline(cat, args.discipline)) continue;

    const safeQty =
      typeof row.quantity === 'number' && Number.isFinite(row.quantity) && row.quantity >= 0
        ? Number(row.quantity.toFixed(2))
        : cat.defaultQty;

    sanitizedItems.push({
      catalogCode: code,
      quantity: safeQty,
      unit: cat.unit,
      confidence: row.confidence === 'confirmed' ? 'confirmed' : 'estimated',
      pageOrSchedule: String(row.pageOrSchedule || 'Sheet 1').slice(0, 140),
      dimensionNote: row.dimensionNote ? String(row.dimensionNote).slice(0, 220) : undefined,
      needsVolumeDimensions: Boolean(row.needsVolumeDimensions),
      extractedAreaM2:
        typeof row.extractedAreaM2 === 'number' &&
        Number.isFinite(row.extractedAreaM2) &&
        row.extractedAreaM2 > 0
          ? Number(row.extractedAreaM2.toFixed(2))
          : undefined,
    });
  }

  return {
    detectedDisciplines: Array.isArray(parsed.detectedDisciplines)
      ? parsed.detectedDisciplines.map((s) => String(s)).slice(0, 12)
      : [],
    summaryNote: String(parsed.summaryNote || '').slice(0, 500),
    warnings: Array.isArray(parsed.warnings)
      ? parsed.warnings.map((w) => String(w).slice(0, 240)).slice(0, 10)
      : [],
    items: sanitizedItems,
  };
}

export function createTakeoffPdfRouter(options?: CreateTakeoffPdfRouterOptions): Router {
  const router = express.Router();
  const verifyToken = options?.verifyToken || verifyFirebaseIdTokenCrypto;
  const extractPdf = options?.extractorFn || runGeminiPdfExtraction;
  const getApiKey = options?.getApiKey || (() => process.env.GEMINI_API_KEY);

  // Scoped 50MB JSON & URL-encoded body parsers for large multi-page PDF drawings
  router.use(express.json({ limit: '50mb' }));
  router.use(express.urlencoded({ limit: '50mb', extended: true }));

  const pdfRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 25,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      ok: false,
      error: {
        code: 'TAKEOFF_PDF_RATE_LIMITED',
        message: 'تم إرسال عدد كبير من طلبات تحليل PDF خلال فترة قصيرة (HTTP 429). يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.',
      },
    },
  });

  router.post('/extract-pdf', pdfRateLimiter, async (req: Request, res: Response): Promise<void> => {
    // Reject spoofed role headers unconditionally
    if (req.headers['x-bunyan-role'] || req.headers['x-bunyan-structural-role']) {
      res.status(403).json({
        ok: false,
        error: {
          code: 'ROLE_ESCALATION_DENIED',
          message: 'غير مسموح بتمرير ترويسات صلاحيات من المتصفح (HTTP 403).',
        },
      });
      return;
    }

    // If a Bearer token is provided by an authenticated session, verify it cryptographically
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        res.status(401).json({
          ok: false,
          error: {
            code: 'EMPTY_TOKEN',
            message: 'رمز المصادقة المرفق فارغ (HTTP 401).',
          },
        });
        return;
      }
      try {
        await verifyToken(token);
      } catch (err) {
        res.status(401).json({
          ok: false,
          error: {
            code: 'INVALID_FIREBASE_TOKEN',
            message: `فشل التحقق من جلسة المستخدم (HTTP 401): ${
              err instanceof Error ? err.message : 'Invalid session token'
            }`,
          },
        });
        return;
      }
    }

    const parsedBody = ExtractPdfRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      const issues = parsedBody.error.issues
        .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
        .join(' | ');
      res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_PDF_REQUEST',
          message: `بيانات طلب تحليل PDF غير مكتملة أو غير صالحة (HTTP 400): ${issues}`,
        },
      });
      return;
    }

    const { fileName, pdfBase64, discipline, projectContext } = parsedBody.data;
    const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = Buffer.from(cleanBase64, 'base64');
    } catch {
      res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_BASE64',
          message: 'تعذر فك ترميز Base64 لملف PDF المرفوع (HTTP 400).',
        },
      });
      return;
    }

    if (pdfBuffer.length < 16 || pdfBuffer.length > MAX_PDF_BYTES) {
      const tooLarge = pdfBuffer.length > MAX_PDF_BYTES;
      res.status(tooLarge ? 413 : 400).json({
        ok: false,
        error: {
          code: tooLarge ? 'PDF_TOO_LARGE' : 'EMPTY_PDF',
          message: tooLarge
            ? `حجم ملف PDF (${(pdfBuffer.length / (1024 * 1024)).toFixed(
                1
              )} MB) يتجاوز الحد الأقصى المسموح به (36 MB / HTTP 413).`
            : 'ملف PDF المرفوع فارغ أو تالف (HTTP 400).',
        },
      });
      return;
    }

    // Check authentic PDF magic header %PDF-
    const headerAscii = pdfBuffer.subarray(0, 5).toString('ascii');
    if (headerAscii !== '%PDF-') {
      res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_PDF_MAGIC_BYTES',
          message: 'الملف المرفوع لا يبدأ بتوقيع %PDF- الصحيح (HTTP 400). يرجى التأكد من أن الملف PDF حقيقي.',
        },
      });
      return;
    }

    const apiKey = (getApiKey() || '').trim();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error: {
          code: 'GEMINI_NOT_CONFIGURED',
          message:
            'مفتاح التحليل الخلفي GEMINI_API_KEY غير مفقود/غير مضبوط في متغيرات البيئة على الخادم (HTTP 503). يرجى إضافته في Settings > Secrets لتفعيل تحليل مخططات PDF.',
        },
      });
      return;
    }

    try {
      const result = await extractPdf({
        pdfBase64: cleanBase64,
        fileName,
        discipline,
        projectContext,
        apiKey,
      });

      res.json({
        ok: true,
        data: result,
      });
    } catch (err) {
      const parsedErr = parseGeminiUpstreamError(err);
      res.status(parsedErr.status).json({
        ok: false,
        error: {
          code: parsedErr.code,
          status: parsedErr.status,
          message: parsedErr.arabicMessage,
          details: parsedErr.rawReason,
        },
      });
    }
  });

  return router;
}
