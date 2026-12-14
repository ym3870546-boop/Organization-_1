export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';
export type Role = 'admin' | 'engineer' | 'accountant';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  companyName?: string;
  biometricRegistered: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type ProjectType =
  | 'villa'
  | 'commercial_tower'
  | 'residential_complex'
  | 'warehouse'
  | 'infrastructure'
  | 'institutional';

export type ProjectStatus =
  | 'permitting'
  | 'under_construction'
  | 'suspended'
  | 'completed';

export interface ConstructionPhase {
  id: string;
  name: string;
  nameEn: string;
  weightPercentage: number;
  progressPercentage: number;
  startDate: string;
  endDate: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'delayed';
}

export interface FinancialMilestone {
  id: string;
  title: string;
  titleEn: string;
  amountAED: number;
  dueDate: string;
  status: 'pending' | 'invoiced' | 'paid';
  invoiceNumber?: string;
}

export interface ProjectDocument {
  id: string;
  name: string;
  category: 'permit' | 'architectural' | 'structural' | 'mep' | 'contract' | 'boq';
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  manifestId?: string;
  localDataUrl?: string;
}

export interface GisBoundaryPoint {
  x: number; // meters relative to plot origin SW corner
  y: number; // meters north
  label?: string;
}

export interface GisPlotData {
  plotNumber: string;
  basinNumber: string;
  sectorName: string;
  emirate: string;
  latitude: number;
  longitude: number;
  plotAreaSqFt: number;
  plotAreaSqM: number;
  builtUpAreaSqFt: number;
  zoning: string;
  setbacks: {
    front: number;
    rear: number;
    sideLeft: number;
    sideRight: number;
  };
  boundaryPoints: GisBoundaryPoint[];
}

export type AuthorityType =
  | 'sharjah_municipality'
  | 'sewa'
  | 'szhp'
  | 'civil_defense'
  | 'planning_survey'
  | 'municipalities_affairs'
  | 'sharjah_housing';

export type TransactionStatus =
  | 'approved'
  | 'in_review'
  | 'action_required'
  | 'pending_inspection';

export interface GovernmentTransaction {
  id: string;
  ownerId: string;
  projectId: string;
  authority: AuthorityType;
  transactionNumber: string;
  serviceName: string;
  status: TransactionStatus;
  reviewEngineer: string;
  officialPortalUrl: string;
  submissionDate?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

// --- 5D BIM Types ---
export type BimDiscipline = 'structural' | 'architectural' | 'mep' | 'site';

export type BimCategory =
  | 'foundation'
  | 'pedestal'
  | 'tie_beam'
  | 'column'
  | 'beam'
  | 'slab'
  | 'wall'
  | 'door_window'
  | 'stair'
  | 'glass'
  | 'mep_hvac'
  | 'mep_plumbing'
  | 'mep_electrical'
  | 'site_grid';

export type BimLevel = 'foundation' | 'ground' | 'level1' | 'level2' | 'level3' | 'roof';

export type BimRenderMode = 'pbr' | 'wireframe' | 'xray' | 'transparent';
export type BimCameraPreset = 'iso' | 'top' | 'front' | 'back' | 'left' | 'right';
export type BimSectionMode = 'none' | 'x' | 'y' | 'z' | 'box';

export interface BimVoidCutout {
  id: string;
  label: string;
  widthM: number;
  heightM: number;
  areaM2: number;
}

export type VerificationStatus =
  | 'verified'
  | 'estimated'
  | 'missing_data'
  | 'needs_review'
  | 'mismatch';

export type ModelBadge =
  | 'BIM VERIFIED'
  | 'PARTIALLY EXTRACTED'
  | 'CALIBRATION REQUIRED'
  | 'HUMAN REVIEW REQUIRED'
  | 'EXTRACTION FAILED';

export type DrawingSourceType = 'ifc' | 'dxf' | 'dwg' | 'vector_pdf' | 'raster_image';

export interface BimElement {
  id: string;
  tag: string;
  name: string;
  nameEn: string;
  discipline: BimDiscipline;
  category: BimCategory;
  level: BimLevel;
  // Geometry in meters (center X, bottom Y, center Z)
  position: { x: number; y: number; z: number };
  dimensions: { width: number; height: number; depth: number };
  rotationY?: number;
  grossAreaM2: number;
  deductedOpeningAreaM2: number;
  netAreaM2: number;
  volumeM3: number;
  lengthM: number;
  voidCutouts?: BimVoidCutout[];
  concreteGrade?: string;
  rebarSpec?: string;
  rebarTons?: number;
  materialName?: string;
  boqCategory: TakeoffCategory;
  boqItemId: string;
  unitRate: number;
  estimatedCost: number;
  verificationStatus: VerificationStatus;
}

export interface BimCalibrationData {
  isCalibrated: boolean;
  scaleRatioLabel: string;
  referenceLengthM: number;
  measuredUnits: number;
  calibratedAt: string;
  calibratedBy: string;
  boqUnlocked: boolean;
}

export interface DrawingAnalysisReport {
  id: string;
  fileName: string;
  sourceType: DrawingSourceType;
  modelBadge: ModelBadge;
  overallStatus: VerificationStatus;
  confidenceScore: number;
  scaleCalibrationLocked: boolean;
  elementCount: number;
  totalEstimatedCostAED: number;
  warnings: string[];
  extractedAt: string;
  disciplineBreakdown: Record<BimDiscipline, number>;
}

// --- Takeoff & PDF Measurement Types ---
export type TakeoffTool =
  | 'select'
  | 'pan'
  | 'calibrate'
  | 'linear'
  | 'polyline'
  | 'area'
  | 'polygon'
  | 'rectangle'
  | 'perimeter'
  | 'volume'
  | 'count'
  | 'deduction';

export type TakeoffCategory =
  | 'excavation'
  | 'concrete'
  | 'steel'
  | 'masonry'
  | 'plastering'
  | 'waterproofing'
  | 'flooring'
  | 'painting'
  | 'ceilings'
  | 'doors_windows'
  | 'electrical'
  | 'plumbing_hvac';

export interface TakeoffPoint {
  x: number; // Immutable PDF points (72 DPI) or SVG canvas base units
  y: number;
}

export type TakeoffUnit = 'm' | 'm2' | 'm3' | 'ton' | 'unit';

export interface TakeoffMeasurement {
  id: string;
  sheetId: string;
  pageNumber: number;
  label: string;
  labelEn: string;
  tool: TakeoffTool;
  category: TakeoffCategory;
  points: TakeoffPoint[];
  heightOrDepth?: number;
  multiplier: number;
  unit: TakeoffUnit;
  rawValue: number;
  finalQuantity: number;
  rateItemId: string;
  unitRateAED: number;
  totalCostAED: number;
  color: string;
  linkedBimElementId?: string;
  notes?: string;
}

export interface TakeoffSheet {
  id: string;
  code: string;
  title: string;
  titleEn: string;
  discipline: BimDiscipline;
  sourceKind: 'blueprint_svg' | 'pdf_page' | 'image';
  width: number;
  height: number;
  pixelsPerMeter: number; // For blueprint_svg (e.g. 40) or PDF pointsPerMeter (e.g. 28.3465)
  scaleLabel: string; // e.g. '1:100'
  calibrated: boolean;
  pageNumber: number;
  rotation: 0 | 90 | 180 | 270;
  svgPreset?: 'A-101' | 'S-101' | 'E-101' | 'M-101';
  imageDataUrl?: string;
  manifestId?: string;
}

export interface RateLibraryItem {
  id: string; // RL-01 .. RL-25
  code: string;
  category: TakeoffCategory;
  name: string;
  nameEn: string;
  unit: TakeoffUnit;
  rateAED: number;
  spec: string;
  specEn: string;
}

export interface CategoryBoqBreakdown {
  category: TakeoffCategory;
  measurementCount: number;
  totalQuantity: number;
  subtotalAED: number;
}

export interface TakeoffProjectSummary {
  subtotalAED: number;
  overheadPercentage: number;
  overheadAED: number;
  profitPercentage: number;
  profitAED: number;
  netBeforeVatAED: number;
  vatPercentage: number; // 5% UAE VAT
  vatAED: number;
  grandTotalAED: number;
  categoryBreakdown: CategoryBoqBreakdown[];
}

export interface Project {
  id: string;
  ownerId: string;
  serialNo?: number;
  projectNumber?: string;
  code: string;
  name: string;
  nameEn: string;
  category: string;
  regionGroup?: string;
  projectType: ProjectType;
  status: ProjectStatus;
  municipalStatusLabel?: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerNationalId: string;
  consultantOffice: string;
  consultantEngineer: string;
  consultantPhone: string;
  consultantLicenseNo: string;
  residentEngineer: string;
  engineerCardNo?: string;
  contractorBranch: string;
  contractorLicenseNo?: string;
  permitNumber: string;
  permitDate: string;
  permitExpiryDate: string;
  licensingAuthority: string;
  registryNotes?: string;
  approvedBudget: number;
  invoicedAmount: number;
  paidAmount: number;
  retentionPercentage: number;
  actualProgress: number;
  plannedProgress: number;
  phases: ConstructionPhase[];
  paymentMilestones: FinancialMilestone[];
  documents: ProjectDocument[];
  gisData: GisPlotData;
  bimElements: BimElement[];
  bimCalibration: BimCalibrationData;
  takeoffSheets: TakeoffSheet[];
  takeoffMeasurements: TakeoffMeasurement[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BackupData {
  version: string;
  exportedAt: string;
  projects: Project[];
  transactions: GovernmentTransaction[];
  rateLibrary: RateLibraryItem[];
}

export interface DocumentManifest {
  id: string;
  ownerId: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  totalSize: number;
  chunkCount: number;
  createdAt: string;
}

export interface DocumentChunk {
  id: string;
  ownerId: string;
  manifestId: string;
  chunkIndex: number;
  data: string;
}

export type WorkspaceRoute =
  | 'dashboard'
  | 'executive'
  | 'projects'
  | 'financials'
  | 'documents'
  | 'reports'
  | 'bim3d'
  | 'bim5d'
  | 'pdf_studio'
  | 'gis'
  | 'government'
  | 'accounts'
  | 'settings';

export type ReportType =
  | 'executive'
  | 'financial'
  | 'progress'
  | 'contractor'
  | 'boq'
  | 'certificates'
  | 'engineering'
  | 'documents';

export interface AlertItem {
  id: string;
  severity: 'critical' | 'warning' | 'info' | 'success';
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  projectId?: string;
  projectRef?: string;
  route: WorkspaceRoute;
  timestamp: string;
}

