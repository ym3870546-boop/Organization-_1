import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import {
  BOQ_CATEGORIES_16,
  BOQ_CATALOG_16,
  BOQ_CATALOG_BY_CODE,
  isCatalogItemAllowedForDiscipline,
} from '../../src/data/boqCatalog16.ts';
import {
  cleanJsonCodeFence,
  createTakeoffPdfRouter,
  parseGeminiUpstreamError,
} from '../../src/modules/takeoff/takeoffPdf.routes.ts';
import {
  computeConcreteVolumeFromDimensions,
  computeDraftMetrics,
  mapApprovedDraftToMeasurements,
  mergeExtractedBatchIntoDraft,
  parseDxfToBoqItems,
} from '../../src/utils/pdfBoqExtractor.ts';

describe('PDF BOQ Extractor: 16-Category Catalog, Discipline Routing, Conflict Deduplication & Secure API', () => {
  it('contains all 16 categories and 72 exact catalog items with mandated rates, P.S. refs, and by-owner flags', () => {
    assert.equal(BOQ_CATEGORIES_16.length, 16);
    assert.equal(BOQ_CATALOG_16.length, 72);

    assert.equal(BOQ_CATALOG_BY_CODE.get('1.1')?.defaultRateAED, 30000);
    assert.equal(BOQ_CATALOG_BY_CODE.get('1.1')?.defaultQty, 1);
    assert.equal(BOQ_CATALOG_BY_CODE.get('3.1')?.defaultByOwner, true);
    assert.equal(BOQ_CATALOG_BY_CODE.get('4.3')?.defaultRateAED, 1200);
    assert.equal(BOQ_CATALOG_BY_CODE.get('6.4')?.defaultRateAED, 11300);
    assert.equal(BOQ_CATALOG_BY_CODE.get('7.2.1')?.psReferenceAED, 150);
    assert.equal(BOQ_CATALOG_BY_CODE.get('7.2.1')?.defaultRateAED, 160);
    assert.equal(BOQ_CATALOG_BY_CODE.get('9.1')?.psReferenceAED, 800);
    assert.equal(BOQ_CATALOG_BY_CODE.get('9.1')?.defaultRateAED, 550);
    assert.equal(BOQ_CATALOG_BY_CODE.get('11.1')?.defaultRateAED, 120000);
    assert.equal(BOQ_CATALOG_BY_CODE.get('13.1')?.defaultRateAED, 112000);
    assert.equal(BOQ_CATALOG_BY_CODE.get('16.3')?.defaultByOwner, true);
    assert.equal(BOQ_CATALOG_BY_CODE.get('16.6')?.defaultRateAED, 576);
    assert.equal(BOQ_CATALOG_BY_CODE.get('16.8')?.psReferenceAED, 9000);
    assert.equal(BOQ_CATALOG_BY_CODE.get('16.8')?.defaultRateAED, 10000);
  });

  it('enforces exact discipline category routing across architectural, structural, plumbing, electrical, and CD/HVAC/Gas', () => {
    // Structural: 02, 04, 05, and 6.4 ONLY
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('2.1')!, 'structural'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('4.3')!, 'structural'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('5.1')!, 'structural'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('6.4')!, 'structural'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('6.1')!, 'structural'), false);

    // Architectural: 06 (excl 6.4), 07, 08, 09, 10, 16 (excl 16.3)
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('6.1')!, 'architectural'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('6.4')!, 'architectural'), false);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('16.6')!, 'architectural'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('16.3')!, 'architectural'), false);

    // Plumbing: 13
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('13.4')!, 'plumbing'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('11.1')!, 'plumbing'), false);

    // Electrical: 11 & 12
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('11.1')!, 'electrical'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('12.1')!, 'electrical'), true);

    // Civil Defense / HVAC / Gas: 14, 15, and 16.3
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('14.1')!, 'hvac_cd_gas'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('15.2')!, 'hvac_cd_gas'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('16.3')!, 'hvac_cd_gas'), true);
    assert.equal(isCatalogItemAllowedForDiscipline(BOQ_CATALOG_BY_CODE.get('16.6')!, 'hvac_cd_gas'), false);
  });

  it('merges batches incrementally and flags cross-sheet duplicates without silent double counting', () => {
    // Batch 1: Site / Architectural PDF reports boundary wall 16.6 = 140 L.M.
    const step1 = mergeExtractedBatchIntoDraft({
      existingDraft: [],
      fileName: 'Arch-Site-Plan.pdf',
      discipline: 'architectural',
      incomingItems: [
        {
          catalogCode: '16.6',
          quantity: 140,
          confidence: 'confirmed',
          pageOrSchedule: 'Sheet A-100 · Site Plan',
        },
        {
          catalogCode: '6.1',
          quantity: 320,
          confidence: 'estimated',
          pageOrSchedule: 'Sheet A-101 · Ground Floor',
        },
      ],
    });
    assert.equal(step1.nextDraft.length, 2);
    assert.equal(step1.conflictCount, 0);

    // Batch 2: Combined boundary/plumbing drawing also mentions 16.6 = 148 L.M. and 13.4 = 8 Manholes
    const step2 = mergeExtractedBatchIntoDraft({
      existingDraft: step1.nextDraft,
      fileName: 'MEP-External.pdf',
      discipline: 'auto',
      incomingItems: [
        {
          catalogCode: '16.6',
          quantity: 148,
          confidence: 'confirmed',
          pageOrSchedule: 'Sheet MEP-01 · Boundary Detail',
        },
        {
          catalogCode: '13.4',
          quantity: 8,
          confidence: 'confirmed',
          pageOrSchedule: 'Sheet P-02 · Drainage Schedule',
        },
      ],
    });

    // Previous 6.1 must remain intact, 16.6 must remain single deduplicated row flagged for review!
    assert.equal(step2.nextDraft.length, 3);
    const fence = step2.nextDraft.find((i) => i.code === '16.6')!;
    assert.equal(fence.hasConflict, true);
    assert.equal(fence.sources.length, 2);
    assert.equal(fence.quantity, 140); // No silent summing!

    // Check byOwner = 0.00 toggle and VAT 5% math
    const metrics = computeDraftMetrics(step2.nextDraft);
    // 6.1: 320*115=36800, 13.4: 8*500=4000, 16.6: 140*576=80640 => total 121440
    assert.equal(metrics.subtotalBeforeVatAED, 121440);
    assert.equal(metrics.vat5AED, 6072);
    assert.equal(metrics.grandTotalInclVatAED, 127512);

    // Compute concrete m3 from area + slab thickness
    const slabM3 = computeConcreteVolumeFromDimensions({ areaM2: 250, slabThicknessM: 0.22 });
    assert.equal(slabM3, 55);

    // Map approved draft to TakeoffMeasurements
    const measurements = mapApprovedDraftToMeasurements({ draftItems: step2.nextDraft });
    assert.ok(measurements.length >= 2);
  });

  it('parses secondary DXF geometry layers into BOQ catalog candidates', () => {
    const sampleDxf = [
      '0', 'SECTION', '2', 'ENTITIES',
      '0', 'LINE', '8', 'A-BOUNDARY-WALL', '10', '0', '20', '0', '11', '85', '21', '0',
      '0', 'CIRCLE', '8', 'P-MANHOLE', '10', '10', '20', '10',
      '0', 'CIRCLE', '8', 'P-MANHOLE', '10', '25', '20', '10',
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n');

    const parsed = parseDxfToBoqItems({
      dxfText: sampleDxf,
      fileName: 'site-fence.dxf',
      discipline: 'auto',
    });

    const fence = parsed.items.find((i) => i.catalogCode === '16.6');
    const mh = parsed.items.find((i) => i.catalogCode === '13.4');
    assert.equal(fence?.quantity, 85);
    assert.equal(mh?.quantity, 2);
  });
});

describe('POST /api/takeoff/extract-pdf Security & Validation Gate', () => {
  let server: http.Server;
  let baseUrl = '';
  let configuredApiKey = '';

  before(async () => {
    const app = express();
    app.use(
      '/api/takeoff',
      createTakeoffPdfRouter({
        getApiKey: () => configuredApiKey,
        extractorFn: async (args) => ({
          detectedDisciplines: [args.discipline],
          summaryNote: `Analyzed ${args.fileName}`,
          warnings: [],
          items: [
            {
              catalogCode: '4.3',
              quantity: 95.5,
              unit: 'm3',
              confidence: 'confirmed',
              pageOrSchedule: 'Page 2 · Footing Schedule',
            },
          ],
        }),
      })
    );

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects non-PDF payloads failing %PDF- magic byte verification with 400', async () => {
    configuredApiKey = 'dummy-server-key';
    const fakePngBase64 = Buffer.from('NOT_A_PDF_FILE_CONTENT').toString('base64');
    const res = await fetch(`${baseUrl}/api/takeoff/extract-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'fake.pdf',
        mimeType: 'application/pdf',
        pdfBase64: fakePngBase64,
        discipline: 'structural',
      }),
    });
    assert.equal(res.status, 400);
    const json = (await res.json()) as { error?: { code?: string } };
    assert.equal(json.error?.code, 'INVALID_PDF_MAGIC_BYTES');
  });

  it('returns explicit 503 error (never fake data) when GEMINI_API_KEY is missing', async () => {
    configuredApiKey = '';
    const validPdfBase64 = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
    const res = await fetch(`${baseUrl}/api/takeoff/extract-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'villa.pdf',
        mimeType: 'application/pdf',
        pdfBase64: validPdfBase64,
        discipline: 'structural',
      }),
    });
    assert.equal(res.status, 503);
    const json = (await res.json()) as { error?: { code?: string } };
    assert.equal(json.error?.code, 'GEMINI_NOT_CONFIGURED');
  });

  it('extracts structured items cleanly when valid PDF and server GEMINI_API_KEY exist', async () => {
    configuredApiKey = 'dummy-server-key';
    const validPdfBase64 = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
    const res = await fetch(`${baseUrl}/api/takeoff/extract-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'structural-villa.pdf',
        mimeType: 'application/pdf',
        pdfBase64: validPdfBase64,
        discipline: 'structural',
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      ok: boolean;
      data: { items: Array<{ catalogCode: string; quantity: number }> };
    };
    assert.equal(json.ok, true);
    assert.equal(json.data.items[0].catalogCode, '4.3');
    assert.equal(json.data.items[0].quantity, 95.5);
  });

  it('cleans markdown ```json fences before JSON.parse and parses Gemini upstream errors with HTTP status and reason', async () => {
    const fenced = '```json\n{"detectedDisciplines":["structural"],"summaryNote":"ok","warnings":[],"items":[]}\n```';
    const cleaned = cleanJsonCodeFence(fenced);
    assert.equal(JSON.parse(cleaned).summaryNote, 'ok');

    const upstreamErr = Object.assign(
      new Error('{"error":{"code":429,"message":"Quota exceeded for model gemini-2.5-flash"}}'),
      { status: 429 }
    );
    const parsedErr = parseGeminiUpstreamError(upstreamErr);
    assert.equal(parsedErr.status, 429);
    assert.match(parsedErr.arabicMessage, /HTTP 429/);
    assert.match(parsedErr.arabicMessage, /Quota exceeded/);

    // Verify route propagates upstream Gemini status & real error message cleanly
    const errApp = express();
    errApp.use(
      '/api/takeoff',
      createTakeoffPdfRouter({
        getApiKey: () => 'dummy-key',
        extractorFn: async () => {
          throw Object.assign(new Error('API key expired or permission denied for PDF'), { status: 403 });
        },
      })
    );
    const errServer = http.createServer(errApp);
    await new Promise<void>((resolve) => errServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = errServer.address();
    const errUrl = addr && typeof addr === 'object' ? `http://127.0.0.1:${addr.port}` : '';
    try {
      const validPdfBase64 = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
      const res = await fetch(`${errUrl}/api/takeoff/extract-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: 'fail-upstream.pdf',
          mimeType: 'application/pdf',
          pdfBase64: validPdfBase64,
          discipline: 'auto',
        }),
      });
      assert.equal(res.status, 403);
      const body = (await res.json()) as { error?: { status?: number; message?: string; details?: string } };
      assert.equal(body.error?.status, 403);
      assert.match(body.error?.message || '', /HTTP 403/);
      assert.match(body.error?.details || '', /API key expired/);
    } finally {
      await new Promise<void>((resolve) => errServer.close(() => resolve()));
    }
  });
});
