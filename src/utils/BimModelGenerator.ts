import type {
  BimDiscipline,
  BimElement,
  Project,
  RateLibraryItem,
} from '../types/bunyan.ts';

export interface BimGenerationOptions {
  typologyOverride?: 'villa' | 'boundary_guard' | 'annex' | 'warehouse' | 'commercial';
  floorsOverride?: number;
}

export function generateParametricBimModel(
  project: Project,
  rateLibrary: RateLibraryItem[],
  options?: BimGenerationOptions
): BimElement[] {
  const rateMap = new Map(rateLibrary.map((r) => [r.id, r.rateAED]));
  const rate = (id: string) => rateMap.get(id) ?? 100;

  const typology = options?.typologyOverride;
  const isTower =
    typology === 'commercial' ||
    (!typology &&
      (project.projectType === 'commercial_tower' ||
        project.projectType === 'residential_complex'));
  const isWarehouse = typology === 'warehouse' || (!typology && project.projectType === 'warehouse');
  const isAnnex = typology === 'annex';
  const isBoundaryGuard = typology === 'boundary_guard';

  const floors =
    options?.floorsOverride && options.floorsOverride >= 1
      ? Math.min(4, Math.round(options.floorsOverride))
      : isTower
        ? 4
        : isWarehouse || isAnnex || isBoundaryGuard
          ? 1
          : 2;

  const spanW = isBoundaryGuard ? 14 : isWarehouse ? 16 : isAnnex ? 7.2 : isTower ? 14 : 9.6;
  const spanD = isBoundaryGuard ? 12 : isWarehouse ? 11 : isAnnex ? 6.0 : isTower ? 12 : 8.4;

  const elements: BimElement[] = [];

  if (isBoundaryGuard) {
    const plotW = Math.max(18, spanW + 4);
    const plotD = Math.max(16, spanD + 4);
    const wallH = 2.6;
    const perim = (plotW + plotD) * 2;
    elements.push({
      id: `gen-site-${project.id}`,
      tag: 'SITE-GRID',
      name: 'حدود القطعة وسور الحماية',
      nameEn: 'Plot Boundary & Perimeter Fence Grid',
      discipline: 'site',
      category: 'site_grid',
      level: 'foundation',
      position: { x: 0, y: 0, z: 0 },
      dimensions: { width: plotW + 2, height: 0.04, depth: plotD + 2 },
      grossAreaM2: project.gisData?.plotAreaSqM || 500,
      deductedOpeningAreaM2: 0,
      netAreaM2: project.gisData?.plotAreaSqM || 500,
      volumeM3: 0,
      lengthM: perim,
      boqCategory: 'excavation',
      boqItemId: 'RL-01',
      unitRate: rate('RL-01'),
      estimatedCost: Number((perim * 0.65 * rate('RL-01')).toFixed(2)),
      verificationStatus: 'verified',
    });

    const fenceSegments: Array<{ id: string; tag: string; name: string; nameEn: string; x: number; z: number; w: number; d: number; len: number }> = [
      { id: 'gen-fence-n', tag: 'FNC-N', name: 'السور الشمالي مع بوابة الدخول', nameEn: 'North Boundary Wall', x: 0, z: -plotD / 2, w: plotW, d: 0.25, len: plotW },
      { id: 'gen-fence-s', tag: 'FNC-S', name: 'السور الجنوبي', nameEn: 'South Boundary Wall', x: 0, z: plotD / 2, w: plotW, d: 0.25, len: plotW },
      { id: 'gen-fence-w', tag: 'FNC-W', name: 'السور الغربي', nameEn: 'West Boundary Wall', x: -plotW / 2, z: 0, w: 0.25, d: plotD, len: plotD },
      { id: 'gen-fence-e', tag: 'FNC-E', name: 'السور الشرقي', nameEn: 'East Boundary Wall', x: plotW / 2, z: 0, w: 0.25, d: plotD, len: plotD },
    ];

    fenceSegments.forEach((seg) => {
      const area = Number((seg.len * wallH).toFixed(2));
      elements.push({
        id: seg.id,
        tag: seg.tag,
        name: seg.name,
        nameEn: seg.nameEn,
        discipline: 'architectural',
        category: 'wall',
        level: 'ground',
        position: { x: seg.x, y: 0.1, z: seg.z },
        dimensions: { width: seg.w, height: wallH, depth: seg.d },
        grossAreaM2: area,
        deductedOpeningAreaM2: 0,
        netAreaM2: area,
        volumeM3: Number((area * 0.2).toFixed(2)),
        lengthM: seg.len,
        materialName: '200mm Solid Cement Block Fence',
        boqCategory: 'masonry',
        boqItemId: 'RL-06',
        unitRate: rate('RL-06'),
        estimatedCost: Number((area * rate('RL-06')).toFixed(2)),
        verificationStatus: 'verified',
      });
    });

    // Guard Room in corner
    const gx = -plotW / 2 + 2.4;
    const gz = -plotD / 2 + 2.2;
    elements.push(
      {
        id: 'gen-guard-fnd',
        tag: 'GRD-FND',
        name: 'قاعدة غرفة الحارس C40 SRC',
        nameEn: 'Guardhouse Strip/Pad Slab Foundation',
        discipline: 'structural',
        category: 'foundation',
        level: 'foundation',
        position: { x: gx, y: -0.4, z: gz },
        dimensions: { width: 4.2, height: 0.4, depth: 3.8 },
        grossAreaM2: 15.96,
        deductedOpeningAreaM2: 0,
        netAreaM2: 15.96,
        volumeM3: 6.38,
        lengthM: 16,
        concreteGrade: 'C40 SRC',
        rebarSpec: 'T14 @ 150mm B/W',
        rebarTons: 0.78,
        boqCategory: 'concrete',
        boqItemId: 'RL-03',
        unitRate: rate('RL-03'),
        estimatedCost: Number((6.38 * rate('RL-03')).toFixed(2)),
        verificationStatus: 'verified',
      },
      {
        id: 'gen-guard-body',
        tag: 'GRD-RM',
        name: 'غرفة الحارس والخدمات (3.8 × 3.4 م)',
        nameEn: 'Guardhouse & Security Room',
        discipline: 'architectural',
        category: 'wall',
        level: 'ground',
        position: { x: gx, y: 0.1, z: gz },
        dimensions: { width: 3.8, height: 3.1, depth: 3.4 },
        grossAreaM2: 44.6,
        deductedOpeningAreaM2: 3.2,
        netAreaM2: 41.4,
        volumeM3: 8.28,
        lengthM: 14.4,
        materialName: '200mm Thermal Block + Plaster',
        boqCategory: 'masonry',
        boqItemId: 'RL-07',
        unitRate: rate('RL-07'),
        estimatedCost: Number((41.4 * rate('RL-07')).toFixed(2)),
        verificationStatus: 'verified',
      },
      {
        id: 'gen-guard-roof',
        tag: 'GRD-RF',
        name: 'سقف غرفة الحارس مع العزل',
        nameEn: 'Guardhouse RC Roof & Combo Waterproofing',
        discipline: 'structural',
        category: 'slab',
        level: 'roof',
        position: { x: gx, y: 3.2, z: gz },
        dimensions: { width: 4.2, height: 0.22, depth: 3.8 },
        grossAreaM2: 15.96,
        deductedOpeningAreaM2: 0,
        netAreaM2: 15.96,
        volumeM3: 3.51,
        lengthM: 16,
        concreteGrade: 'C40 OPC + Combo',
        rebarSpec: 'T12 @ 150mm',
        rebarTons: 0.42,
        boqCategory: 'waterproofing',
        boqItemId: 'RL-12',
        unitRate: rate('RL-12'),
        estimatedCost: Number((15.96 * rate('RL-12')).toFixed(2)),
        verificationStatus: 'verified',
      }
    );

    return elements;
  }

  // 1. Site Grid
  elements.push({
    id: `gen-site-${project.id}`,
    tag: 'SITE-GRID',
    name: 'شبكة محاور الموقع والارتدادات',
    nameEn: 'Site Boundary & Structural Axis Grid',
    discipline: 'site',
    category: 'site_grid',
    level: 'foundation',
    position: { x: 0, y: 0, z: 0 },
    dimensions: {
      width: Math.max(18, spanW + 8),
      height: 0.04,
      depth: Math.max(18, spanD + 8),
    },
    grossAreaM2: project.gisData?.plotAreaSqM || 750,
    deductedOpeningAreaM2: 0,
    netAreaM2: project.gisData?.plotAreaSqM || 750,
    volumeM3: 0,
    lengthM: 100,
    boqCategory: 'excavation',
    boqItemId: 'RL-01',
    unitRate: rate('RL-01'),
    estimatedCost: (project.gisData?.plotAreaSqM || 750) * 0.6 * rate('RL-01'),
    verificationStatus: 'verified',
  });

  // 2. Foundations & Columns Grid (3x3)
  const xs = [-spanW / 2, 0, spanW / 2];
  const zs = [-spanD / 2, 0, spanD / 2];
  let colIdx = 1;

  for (const x of xs) {
    for (const z of zs) {
      const fVol = 2.2 * 2.2 * 0.6;
      elements.push({
        id: `gen-fnd-${colIdx}`,
        tag: `F-${String(colIdx).padStart(2, '0')}`,
        name: `قاعدة خرسانية مسلحة F${colIdx}`,
        nameEn: `RC Pad Footing F-${colIdx}`,
        discipline: 'structural',
        category: 'foundation',
        level: 'foundation',
        position: { x, y: -1.4, z },
        dimensions: { width: 2.2, height: 0.6, depth: 2.2 },
        grossAreaM2: 4.84,
        deductedOpeningAreaM2: 0,
        netAreaM2: 4.84,
        volumeM3: Number(fVol.toFixed(2)),
        lengthM: 2.2,
        concreteGrade: 'C40 SRC',
        rebarSpec: 'T16 @ 150mm B/W',
        rebarTons: 0.36,
        boqCategory: 'concrete',
        boqItemId: 'RL-03',
        unitRate: rate('RL-03'),
        estimatedCost: Number((fVol * rate('RL-03')).toFixed(2)),
        verificationStatus: 'verified',
      });

      elements.push({
        id: `gen-ped-${colIdx}`,
        tag: `PED-${String(colIdx).padStart(2, '0')}`,
        name: `رقبة عمود PED-${colIdx}`,
        nameEn: `Column Pedestal PED-${colIdx}`,
        discipline: 'structural',
        category: 'pedestal',
        level: 'foundation',
        position: { x, y: -0.8, z },
        dimensions: { width: 0.45, height: 0.8, depth: 0.55 },
        grossAreaM2: 1.6,
        deductedOpeningAreaM2: 0,
        netAreaM2: 1.6,
        volumeM3: 0.2,
        lengthM: 0.8,
        concreteGrade: 'C40 SRC',
        rebarSpec: '8T16 + T8@150',
        rebarTons: 0.08,
        boqCategory: 'concrete',
        boqItemId: 'RL-03',
        unitRate: rate('RL-03'),
        estimatedCost: Number((0.2 * rate('RL-03')).toFixed(2)),
        verificationStatus: 'verified',
      });

      colIdx++;
    }
  }

  // Tie Beams along X
  for (const z of [zs[0], zs[2]]) {
    const vol = spanW * 0.5 * 0.3;
    elements.push({
      id: `gen-tb-${z}`,
      tag: `TB-${z < 0 ? 'N' : 'S'}`,
      name: `ميدة أرضية ${z < 0 ? 'شمالية' : 'جنوبية'}`,
      nameEn: `Ground Tie Beam (${z < 0 ? 'North' : 'South'})`,
      discipline: 'structural',
      category: 'tie_beam',
      level: 'foundation',
      position: { x: 0, y: -0.5, z },
      dimensions: { width: spanW, height: 0.5, depth: 0.3 },
      grossAreaM2: spanW,
      deductedOpeningAreaM2: 0,
      netAreaM2: spanW,
      volumeM3: Number(vol.toFixed(2)),
      lengthM: spanW,
      concreteGrade: 'C40 SRC',
      rebarSpec: '6T16 + T8@150',
      rebarTons: 0.24,
      boqCategory: 'concrete',
      boqItemId: 'RL-03',
      unitRate: rate('RL-03'),
      estimatedCost: Number((vol * rate('RL-03')).toFixed(2)),
      verificationStatus: 'verified',
    });
  }

  // Floors loop
  const floorHeight = 3.5;
  for (let f = 0; f < floors; f++) {
    const levelName = f === 0 ? 'ground' : f === 1 ? 'level1' : f === 2 ? 'level2' : 'level3';
    const baseY = f * floorHeight;

    // Floor Slab
    const slabArea = (spanW + 1.2) * (spanD + 1.2);
    const slabVol = slabArea * 0.22;
    elements.push({
      id: `gen-slb-${f}`,
      tag: `SLB-L${f}`,
      name: `بلاطة الطابق ${f === 0 ? 'الأرضي' : f}`,
      nameEn: `Floor ${f} RC Slab (220mm)`,
      discipline: 'structural',
      category: 'slab',
      level: levelName,
      position: { x: 0, y: baseY, z: 0 },
      dimensions: { width: spanW + 1.2, height: 0.22, depth: spanD + 1.2 },
      grossAreaM2: Number(slabArea.toFixed(2)),
      deductedOpeningAreaM2: f > 0 ? 5.4 : 0,
      netAreaM2: Number((slabArea - (f > 0 ? 5.4 : 0)).toFixed(2)),
      volumeM3: Number(slabVol.toFixed(2)),
      lengthM: (spanW + spanD + 2.4) * 2,
      concreteGrade: 'C40 OPC',
      rebarSpec: 'T12 @ 150mm B/W',
      rebarTons: Number((slabVol * 0.11).toFixed(2)),
      boqCategory: 'concrete',
      boqItemId: 'RL-04',
      unitRate: rate('RL-04'),
      estimatedCost: Number((slabVol * rate('RL-04')).toFixed(2)),
      verificationStatus: 'verified',
    });

    // Columns per floor
    let cNum = 1;
    for (const x of xs) {
      for (const z of zs) {
        const cVol = 0.35 * 0.5 * (floorHeight - 0.22);
        elements.push({
          id: `gen-col-f${f}-${cNum}`,
          tag: `C${f}-${cNum}`,
          name: `عمود الطابق ${f} رقم ${cNum}`,
          nameEn: `Level ${f} Column C${cNum}`,
          discipline: 'structural',
          category: 'column',
          level: levelName,
          position: { x, y: baseY + 0.22, z },
          dimensions: { width: 0.35, height: floorHeight - 0.22, depth: 0.5 },
          grossAreaM2: 5.5,
          deductedOpeningAreaM2: 0,
          netAreaM2: 5.5,
          volumeM3: Number(cVol.toFixed(2)),
          lengthM: floorHeight - 0.22,
          concreteGrade: 'C40 OPC',
          rebarSpec: '10T16 + T8@150',
          rebarTons: 0.12,
          boqCategory: 'concrete',
          boqItemId: 'RL-04',
          unitRate: rate('RL-04'),
          estimatedCost: Number((cVol * rate('RL-04')).toFixed(2)),
          verificationStatus: 'verified',
        });
        cNum++;
      }
    }

    // Perimeter Walls
    const wallH = floorHeight - 0.25;
    const northGross = spanW * wallH;
    const voidArea = 4.2;
    elements.push({
      id: `gen-wall-n-${f}`,
      tag: `W-N-${f}`,
      name: `جدار الواجهة الشمالية — طابق ${f}`,
      nameEn: `North Facade Thermal Wall L${f}`,
      discipline: 'architectural',
      category: 'wall',
      level: levelName,
      position: { x: 0, y: baseY + 0.22, z: -spanD / 2 },
      dimensions: { width: spanW, height: wallH, depth: 0.2 },
      grossAreaM2: Number(northGross.toFixed(2)),
      deductedOpeningAreaM2: voidArea,
      netAreaM2: Number((northGross - voidArea).toFixed(2)),
      volumeM3: Number(((northGross - voidArea) * 0.2).toFixed(2)),
      lengthM: spanW,
      voidCutouts: [{ id: `vc-n-${f}`, label: 'Facade Glazing', widthM: 2.4, heightM: 1.75, areaM2: voidArea }],
      materialName: '200mm Thermal Insulated Block',
      boqCategory: 'masonry',
      boqItemId: 'RL-07',
      unitRate: rate('RL-07'),
      estimatedCost: Number(((northGross - voidArea) * rate('RL-07')).toFixed(2)),
      verificationStatus: 'verified',
    });

    elements.push({
      id: `gen-wall-s-${f}`,
      tag: `W-S-${f}`,
      name: `جدار الواجهة الجنوبية — طابق ${f}`,
      nameEn: `South Facade Thermal Wall L${f}`,
      discipline: 'architectural',
      category: 'wall',
      level: levelName,
      position: { x: 0, y: baseY + 0.22, z: spanD / 2 },
      dimensions: { width: spanW, height: wallH, depth: 0.2 },
      grossAreaM2: Number(northGross.toFixed(2)),
      deductedOpeningAreaM2: 2.8,
      netAreaM2: Number((northGross - 2.8).toFixed(2)),
      volumeM3: Number(((northGross - 2.8) * 0.2).toFixed(2)),
      lengthM: spanW,
      materialName: '200mm Thermal Insulated Block',
      boqCategory: 'masonry',
      boqItemId: 'RL-07',
      unitRate: rate('RL-07'),
      estimatedCost: Number(((northGross - 2.8) * rate('RL-07')).toFixed(2)),
      verificationStatus: 'verified',
    });

    const sideGross = spanD * wallH;
    elements.push({
      id: `gen-wall-w-${f}`,
      tag: `W-W-${f}`,
      name: `الجدار الغربي — طابق ${f}`,
      nameEn: `West Thermal Wall L${f}`,
      discipline: 'architectural',
      category: 'wall',
      level: levelName,
      position: { x: -spanW / 2, y: baseY + 0.22, z: 0 },
      dimensions: { width: 0.2, height: wallH, depth: spanD },
      grossAreaM2: Number(sideGross.toFixed(2)),
      deductedOpeningAreaM2: 1.8,
      netAreaM2: Number((sideGross - 1.8).toFixed(2)),
      volumeM3: Number(((sideGross - 1.8) * 0.2).toFixed(2)),
      lengthM: spanD,
      materialName: '200mm Thermal Insulated Block',
      boqCategory: 'masonry',
      boqItemId: 'RL-07',
      unitRate: rate('RL-07'),
      estimatedCost: Number(((sideGross - 1.8) * rate('RL-07')).toFixed(2)),
      verificationStatus: 'verified',
    });

    elements.push({
      id: `gen-wall-e-${f}`,
      tag: `W-E-${f}`,
      name: `الجدار الشرقي — طابق ${f}`,
      nameEn: `East Thermal Wall L${f}`,
      discipline: 'architectural',
      category: 'wall',
      level: levelName,
      position: { x: spanW / 2, y: baseY + 0.22, z: 0 },
      dimensions: { width: 0.2, height: wallH, depth: spanD },
      grossAreaM2: Number(sideGross.toFixed(2)),
      deductedOpeningAreaM2: 1.8,
      netAreaM2: Number((sideGross - 1.8).toFixed(2)),
      volumeM3: Number(((sideGross - 1.8) * 0.2).toFixed(2)),
      lengthM: spanD,
      materialName: '200mm Thermal Insulated Block',
      boqCategory: 'masonry',
      boqItemId: 'RL-07',
      unitRate: rate('RL-07'),
      estimatedCost: Number(((sideGross - 1.8) * rate('RL-07')).toFixed(2)),
      verificationStatus: 'verified',
    });

    // Glazing panel on North facade
    elements.push({
      id: `gen-glz-${f}`,
      tag: `GLZ-L${f}`,
      name: `واجهة زجاجية مزدوجة — طابق ${f}`,
      nameEn: `Double-Glazed Thermal Window L${f}`,
      discipline: 'architectural',
      category: 'glass',
      level: levelName,
      position: { x: 0, y: baseY + 0.9, z: -spanD / 2 - 0.06 },
      dimensions: { width: 2.6, height: 1.8, depth: 0.1 },
      grossAreaM2: 4.68,
      deductedOpeningAreaM2: 0,
      netAreaM2: 4.68,
      volumeM3: 0.47,
      lengthM: 2.6,
      materialName: '24mm Low-E DGU',
      boqCategory: 'doors_windows',
      boqItemId: 'RL-20',
      unitRate: rate('RL-20'),
      estimatedCost: Number((4.68 * rate('RL-20')).toFixed(2)),
      verificationStatus: 'verified',
    });
  }

  // Roof Slab + Combo Waterproofing
  const roofY = floors * floorHeight;
  const roofArea = (spanW + 1.4) * (spanD + 1.4);
  elements.push({
    id: 'gen-slb-roof',
    tag: 'SLB-ROOF',
    name: 'بلاطة السطح + العزل المائي والحراري Combo',
    nameEn: 'Roof Slab & Combo Waterproofing System',
    discipline: 'structural',
    category: 'slab',
    level: 'roof',
    position: { x: 0, y: roofY, z: 0 },
    dimensions: { width: spanW + 1.4, height: 0.24, depth: spanD + 1.4 },
    grossAreaM2: Number(roofArea.toFixed(2)),
    deductedOpeningAreaM2: 0,
    netAreaM2: Number(roofArea.toFixed(2)),
    volumeM3: Number((roofArea * 0.24).toFixed(2)),
    lengthM: (spanW + spanD + 2.8) * 2,
    concreteGrade: 'C40 OPC + Combo',
    rebarSpec: 'T12 @ 150mm B/W',
    rebarTons: 2.2,
    boqCategory: 'waterproofing',
    boqItemId: 'RL-12',
    unitRate: rate('RL-12'),
    estimatedCost: Number((roofArea * rate('RL-12')).toFixed(2)),
    verificationStatus: 'verified',
  });

  // MEP Trunk
  elements.push({
    id: 'gen-mep-hvac',
    tag: 'HVAC-TRUNK',
    name: 'دكت التكييف المركزي الرئيسي',
    nameEn: 'Main GI HVAC Supply Trunk',
    discipline: 'mep',
    category: 'mep_hvac',
    level: 'ground',
    position: { x: 0, y: 2.9, z: 0 },
    dimensions: { width: spanW - 2, height: 0.3, depth: 0.45 },
    grossAreaM2: 6,
    deductedOpeningAreaM2: 0,
    netAreaM2: 6,
    volumeM3: 1.0,
    lengthM: spanW - 2,
    boqCategory: 'plumbing_hvac',
    boqItemId: 'RL-25',
    unitRate: rate('RL-25'),
    estimatedCost: Number(((spanW - 2) * rate('RL-25')).toFixed(2)),
    verificationStatus: 'verified',
  });

  elements.push({
    id: 'gen-mep-plumb',
    tag: 'PLB-STACK',
    name: 'خط الصرف والتغذية الرأسي',
    nameEn: 'Vertical Plumbing Stack (UPVC/PPR)',
    discipline: 'mep',
    category: 'mep_plumbing',
    level: 'ground',
    position: { x: spanW / 2 - 0.8, y: 0.2, z: spanD / 2 - 0.8 },
    dimensions: { width: 0.25, height: roofY, depth: 0.25 },
    grossAreaM2: 2,
    deductedOpeningAreaM2: 0,
    netAreaM2: 2,
    volumeM3: 0.4,
    lengthM: roofY * 2,
    boqCategory: 'plumbing_hvac',
    boqItemId: 'RL-24',
    unitRate: rate('RL-24'),
    estimatedCost: Number((roofY * 2 * rate('RL-24')).toFixed(2)),
    verificationStatus: 'verified',
  });

  return elements;
}

export function summarizeDisciplineCounts(elements: BimElement[]): Record<BimDiscipline, number> {
  return elements.reduce(
    (acc, el) => {
      acc[el.discipline] = (acc[el.discipline] || 0) + 1;
      return acc;
    },
    { structural: 0, architectural: 0, mep: 0, site: 0 } as Record<BimDiscipline, number>
  );
}
