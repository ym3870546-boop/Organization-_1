/**
 * Generates a valid, multi-page vector PDF 1.4 binary in memory containing
 * Sharjah Municipality A3 engineering blueprint sheets (A-101, S-101, E-101)
 * so pdfjs-dist renders crisp vector geometry immediately without external files.
 */

function buildPageContent(sheetCode: string, title: string, mode: 'arch' | 'struct' | 'mep'): string {
  const cmds: string[] = [];
  // A3 Landscape in 72 DPI: 1190.55 x 841.89 pt
  // Outer engineering border
  cmds.push('0.12 0.16 0.24 RG 1.5 w 24 24 1142 794 re S');
  cmds.push('0.25 0.32 0.45 RG 0.6 w 32 32 1126 778 re S');

  // Title block bottom-right
  cmds.push('0.96 0.97 0.98 rg 840 32 318 110 re f');
  cmds.push('0.12 0.16 0.24 RG 1.0 w 840 32 318 110 re S');
  cmds.push('840 105 m 1158 105 l S 840 70 m 1158 70 l S');

  // Grid axes (1:100 scale => 28.3465 pt per meter)
  const ppm = 28.3465;
  const originX = 160;
  const originY = 170;
  const gridCols = [0, 4.5, 9.0, 14.0, 19.0];
  const gridRows = [0, 4.0, 8.5, 13.0, 17.5];

  cmds.push('0.75 0.80 0.88 RG 0.4 w [4 4] 0 d');
  for (const cx of gridCols) {
    const x = (originX + cx * ppm).toFixed(2);
    cmds.push(`${x} ${originY - 30} m ${x} ${(originY + 17.5 * ppm + 30).toFixed(2)} l S`);
  }
  for (const cy of gridRows) {
    const y = (originY + cy * ppm).toFixed(2);
    cmds.push(`${originX - 30} ${y} m ${(originX + 19.0 * ppm + 30).toFixed(2)} ${y} l S`);
  }
  cmds.push('[] 0 d');

  // Plot Boundary Setback Envelope
  cmds.push('0.85 0.46 0.02 RG 1.2 w [8 4] 0 d');
  cmds.push(`${originX} ${originY} ${(19 * ppm).toFixed(2)} ${(17.5 * ppm).toFixed(2)} re S`);
  cmds.push('[] 0 d');

  // Building Footprint: 12m x 10m centered inside plot
  const bx = originX + 3.5 * ppm;
  const by = originY + 3.5 * ppm;
  const bw = 12.0 * ppm;
  const bh = 10.0 * ppm;

  if (mode === 'arch') {
    // External thermal walls (double line)
    cmds.push('0.08 0.12 0.20 RG 2.2 w');
    cmds.push(`${bx.toFixed(2)} ${by.toFixed(2)} ${bw.toFixed(2)} ${bh.toFixed(2)} re S`);
    cmds.push(`${(bx + 6).toFixed(2)} ${(by + 6).toFixed(2)} ${(bw - 12).toFixed(2)} ${(bh - 12).toFixed(2)} re S`);
    // Internal partitions: Majlis, Living, Kitchen, Stairwell
    cmds.push('1.2 w');
    cmds.push(`${(bx + bw * 0.48).toFixed(2)} ${by.toFixed(2)} m ${(bx + bw * 0.48).toFixed(2)} ${(by + bh).toFixed(2)} l S`);
    cmds.push(`${bx.toFixed(2)} ${(by + bh * 0.52).toFixed(2)} m ${(bx + bw).toFixed(2)} ${(by + bh * 0.52).toFixed(2)} l S`);
    // Staircase treads
    cmds.push('0.35 0.45 0.60 RG 0.8 w');
    for (let s = 0; s < 10; s++) {
      const sy = by + bh * 0.52 + 12 + s * 9;
      cmds.push(`${(bx + bw * 0.52).toFixed(2)} ${sy.toFixed(2)} m ${(bx + bw * 0.68).toFixed(2)} ${sy.toFixed(2)} l S`);
    }
  } else if (mode === 'struct') {
    // Tie beams
    cmds.push('0.20 0.35 0.55 RG 1.8 w');
    cmds.push(`${bx.toFixed(2)} ${by.toFixed(2)} ${bw.toFixed(2)} ${bh.toFixed(2)} re S`);
    cmds.push(`${(bx + bw * 0.5).toFixed(2)} ${by.toFixed(2)} m ${(bx + bw * 0.5).toFixed(2)} ${(by + bh).toFixed(2)} l S`);
    cmds.push(`${bx.toFixed(2)} ${(by + bh * 0.5).toFixed(2)} m ${(bx + bw).toFixed(2)} ${(by + bh * 0.5).toFixed(2)} l S`);
    // Pad Footings + Columns at 3x3 grid
    for (let ix = 0; ix < 3; ix++) {
      for (let iy = 0; iy < 3; iy++) {
        const cx = bx + ix * (bw * 0.5);
        const cy = by + iy * (bh * 0.5);
        cmds.push('0.80 0.32 0.05 RG 1.2 w');
        cmds.push(`${(cx - 24).toFixed(2)} ${(cy - 24).toFixed(2)} 48 48 re S`);
        cmds.push('0.10 0.15 0.25 rg');
        cmds.push(`${(cx - 6).toFixed(2)} ${(cy - 6).toFixed(2)} 12 12 re f`);
      }
    }
  } else {
    // MEP layout: architectural outline + blue/amber circuits
    cmds.push('0.45 0.52 0.62 RG 1.0 w');
    cmds.push(`${bx.toFixed(2)} ${by.toFixed(2)} ${bw.toFixed(2)} ${bh.toFixed(2)} re S`);
    // Electrical conduits & LED fixture markers
    cmds.push('0.85 0.65 0.05 RG 1.4 w');
    for (let ix = 1; ix <= 4; ix++) {
      for (let iy = 1; iy <= 3; iy++) {
        const lx = bx + ix * (bw / 5);
        const ly = by + iy * (bh / 4);
        cmds.push(`${(lx - 5).toFixed(2)} ${(ly - 5).toFixed(2)} 10 10 re S`);
      }
    }
    // HVAC main trunk
    cmds.push('0.02 0.55 0.78 RG 2.0 w');
    cmds.push(`${(bx + 20).toFixed(2)} ${(by + bh * 0.5).toFixed(2)} m ${(bx + bw - 20).toFixed(2)} ${(by + bh * 0.5).toFixed(2)} l S`);
  }

  // Scale Bar 0 - 5m - 10m (at 1:100 => 5m = 141.73pt, 10m = 283.46pt)
  cmds.push('0.10 0.14 0.20 RG 1.2 w');
  cmds.push(`60 58 ${(10 * ppm).toFixed(2)} 10 re S`);
  cmds.push('0.10 0.14 0.20 rg');
  cmds.push(`60 58 ${(5 * ppm).toFixed(2)} 10 re f`);

  // Text annotations using F1 Helvetica
  cmds.push('BT /F1 13 Tf 0.08 0.12 0.20 rg 855 118 Td (' + title + ') Tj ET');
  cmds.push('BT /F1 10 Tf 0.30 0.35 0.42 rg 855 84 Td (PROJECT: BNY-2026-001 SHARJAH VILLA) Tj ET');
  cmds.push('BT /F1 10 Tf 0.72 0.35 0.02 rg 855 48 Td (SHEET: ' + sheetCode + '  |  SCALE 1:100  |  PLOT 4182) Tj ET');
  cmds.push('BT /F1 9 Tf 0.15 0.20 0.28 rg 60 76 Td (SCALE BAR 1:100:   0m          5m                    10m) Tj ET');

  return cmds.join('\n');
}

export function generateSampleEngineeringPdf(): Uint8Array {
  const pages: { code: string; title: string; mode: 'arch' | 'struct' | 'mep' }[] = [
    { code: 'A-101', title: 'GROUND FLOOR ARCHITECTURAL PLAN', mode: 'arch' },
    { code: 'S-101', title: 'FOUNDATION & COLUMN GRID S-101', mode: 'struct' },
    { code: 'E-101', title: 'MEP LIGHTING & HVAC LAYOUT', mode: 'mep' },
  ];

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pageObjIds = pages.map((_, idx) => 4 + idx * 2);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  pages.forEach((p, idx) => {
    const pageId = 4 + idx * 2;
    const contentId = 5 + idx * 2;
    const stream = buildPageContent(p.code, p.title, p.mode);
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1190.55 841.89] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}
