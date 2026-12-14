import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { UAE_RATE_LIBRARY } from '../data/rateLibrary';
import { REGION_GROUPS, SHARJAH_VILLA_SHEETS } from '../data/seedData';
import { PROJECT_STATUS_LABELS, PROJECT_TYPE_LABELS } from '../i18n/translations';
import { Language, Project, ProjectStatus, ProjectType } from '../types/bunyan';
import { generateParametricBimModel } from '../utils/BimModelGenerator';

interface ProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  initialProject?: Project | null;
  financialEditLocked?: boolean;
  onSave: (project: Project) => void;
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  isOpen,
  onClose,
  lang,
  initialProject,
  financialEditLocked = false,
  onSave,
}) => {
  const isAr = lang === 'ar';
  const [code, setCode] = useState('SHJ-77001');
  const [projectNumber, setProjectNumber] = useState('77001');
  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('villa');
  const [status, setStatus] = useState<ProjectStatus>('permitting');
  const [municipalStatusLabel, setMunicipalStatusLabel] = useState('مبدئي');
  const [regionGroup, setRegionGroup] = useState<string>(REGION_GROUPS[0]);
  const [contractorBranch, setContractorBranch] = useState('واحة المدام لمقاولات البناء ذ.م.م');
  const [residentEngineer, setResidentEngineer] = useState('خالد محمد حمد النيل احمد');
  const [engineerCardNo, setEngineerCardNo] = useState('103882');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('+971 50 ');
  const [consultantOffice, setConsultantOffice] = useState('');
  const [consultantEngineer, setConsultantEngineer] = useState('');
  const [permitNumber, setPermitNumber] = useState('101/2026');
  const [approvedBudget, setApprovedBudget] = useState(1450000);
  const [plotNumber, setPlotNumber] = useState('1001');
  const [sectorName, setSectorName] = useState('المدام / الصناعية');
  const [plotAreaSqM, setPlotAreaSqM] = useState(750);

  useEffect(() => {
    if (initialProject) {
      setCode(initialProject.code);
      setProjectNumber(initialProject.projectNumber || initialProject.code);
      setName(initialProject.name);
      setNameEn(initialProject.nameEn);
      setProjectType(initialProject.projectType);
      setStatus(initialProject.status);
      setMunicipalStatusLabel(initialProject.municipalStatusLabel || 'قائم');
      setRegionGroup(initialProject.regionGroup || REGION_GROUPS[0]);
      setContractorBranch(initialProject.contractorBranch);
      setResidentEngineer(initialProject.residentEngineer);
      setEngineerCardNo(initialProject.engineerCardNo || '');
      setOwnerName(initialProject.ownerName);
      setOwnerPhone(initialProject.ownerPhone);
      setConsultantOffice(initialProject.consultantOffice);
      setConsultantEngineer(initialProject.consultantEngineer);
      setPermitNumber(initialProject.permitNumber);
      setApprovedBudget(initialProject.approvedBudget);
      setPlotNumber(initialProject.gisData.plotNumber);
      setSectorName(initialProject.gisData.sectorName);
      setPlotAreaSqM(initialProject.gisData.plotAreaSqM);
    } else {
      const randNum = String(Math.floor(Math.random() * 9000 + 77000));
      setProjectNumber(randNum);
      setCode(`SHJ-${randNum}`);
      setName('');
      setNameEn('');
      setProjectType('villa');
      setStatus('permitting');
      setMunicipalStatusLabel('مبدئي');
      setRegionGroup(REGION_GROUPS[0]);
      setContractorBranch('واحة المدام لمقاولات البناء ذ.م.م');
      setResidentEngineer('خالد محمد حمد النيل احمد');
      setEngineerCardNo('103882');
      setOwnerName('');
      setOwnerPhone('+971 50 ');
      setConsultantOffice('أركان العمارة للاستشارات الهندسية ذ.م.م');
      setConsultantEngineer('أركان العمارة للاستشارات الهندسية ذ.م.م');
      setPermitNumber(`${Math.floor(Math.random() * 190 + 10)}/2026`);
      setApprovedBudget(1250000);
      setPlotNumber('950');
      setSectorName('المدام / الصناعية');
      setPlotAreaSqM(750);
    }
  }, [initialProject, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = initialProject?.id || `shj-custom-${Date.now()}`;
    const widthM = Math.round(Math.sqrt(plotAreaSqM * 0.85));
    const depthM = Math.round(plotAreaSqM / Math.max(10, widthM));
    const contractorLic = contractorBranch.includes('بناء الابتكار')
      ? '916335'
      : contractorBranch === 'مشترك'
        ? '916335 / 601364'
        : '601364';

    const baseProject: Project = initialProject
      ? {
          ...initialProject,
          projectNumber,
          code,
          name: name || nameEn || code,
          nameEn: nameEn || name || code,
          regionGroup,
          projectType,
          status,
          municipalStatusLabel,
          contractorBranch,
          contractorLicenseNo: contractorLic,
          residentEngineer,
          engineerCardNo,
          ownerName,
          ownerPhone,
          consultantOffice,
          consultantEngineer,
          permitNumber,
          approvedBudget: Number(approvedBudget) || 0,
          gisData: {
            ...initialProject.gisData,
            plotNumber,
            sectorName,
            plotAreaSqM: Number(plotAreaSqM) || 750,
            plotAreaSqFt: Math.round((Number(plotAreaSqM) || 750) * 10.7639),
          },
        }
      : {
          id,
          ownerId: 'local-demo-user',
          projectNumber,
          code,
          name: name || 'مشروع إنشائي جديد',
          nameEn: nameEn || name || 'New Sharjah Engineering Project',
          category: regionGroup,
          regionGroup,
          projectType,
          status,
          municipalStatusLabel,
          ownerName: ownerName || `مالك القطعة ${plotNumber}`,
          ownerPhone,
          ownerEmail: 'owner@sharjah.ae',
          ownerNationalId: `SHJ-PLT-${plotNumber}`,
          consultantOffice,
          consultantEngineer,
          consultantPhone: '+971 6 555 0100',
          consultantLicenseNo: 'SHJ-CON-2026-101',
          residentEngineer,
          engineerCardNo,
          contractorBranch,
          contractorLicenseNo: contractorLic,
          permitNumber,
          permitDate: new Date().toISOString().slice(0, 10),
          permitExpiryDate: '2028-11-17',
          licensingAuthority: 'بلدية مدينة الشارقة — إدارة الهندسة',
          approvedBudget: Number(approvedBudget) || 0,
          invoicedAmount: 0,
          paidAmount: 0,
          retentionPercentage: 10,
          actualProgress: 0,
          plannedProgress: 5,
          phases: [
            {
              id: `ph-${Date.now()}-1`,
              name: 'الترخيص والحفر والأساسات',
              nameEn: 'Permitting, Excavation & Substructure',
              weightPercentage: 30,
              progressPercentage: 0,
              startDate: new Date().toISOString().slice(0, 10),
              endDate: '2027-03-01',
              status: 'not_started',
            },
            {
              id: `ph-${Date.now()}-2`,
              name: 'الهيكل الإنشائي والتشطيبات',
              nameEn: 'Superstructure & Finishes',
              weightPercentage: 70,
              progressPercentage: 0,
              startDate: '2027-03-02',
              endDate: '2027-11-01',
              status: 'not_started',
            },
          ],
          paymentMilestones: [],
          documents: [],
          gisData: {
            plotNumber,
            basinNumber: sectorName.split('/')[0].trim(),
            sectorName,
            emirate: 'الشارقة / Sharjah',
            latitude: 25.1562,
            longitude: 55.7745,
            plotAreaSqM: Number(plotAreaSqM) || 750,
            plotAreaSqFt: Math.round((Number(plotAreaSqM) || 750) * 10.7639),
            builtUpAreaSqFt: Math.round((Number(plotAreaSqM) || 750) * 10.7639 * 0.6),
            zoning: projectType === 'villa' ? 'R1 — سكني خاص' : 'COM/IND — معتمد',
            setbacks: { front: 5, rear: 3, sideLeft: 2.5, sideRight: 2.5 },
            boundaryPoints: [
              { x: 0, y: 0, label: 'P1' },
              { x: widthM, y: 0, label: 'P2' },
              { x: widthM, y: depthM, label: 'P3' },
              { x: 0, y: depthM, label: 'P4' },
            ],
          },
          bimElements: [],
          bimCalibration: {
            isCalibrated: true,
            scaleRatioLabel: '1:100',
            referenceLengthM: 10,
            measuredUnits: 400,
            calibratedAt: new Date().toISOString().slice(0, 10),
            calibratedBy: residentEngineer || 'Engineer',
            boqUnlocked: true,
          },
          takeoffSheets: SHARJAH_VILLA_SHEETS,
          takeoffMeasurements: [],
        };

    if (!initialProject) {
      baseProject.bimElements = generateParametricBimModel(
        baseProject,
        UAE_RATE_LIBRARY
      );
    }

    onSave(baseProject);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050B18]/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl holo-card rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-cyan-500/20">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {initialProject
              ? isAr
                ? 'تعديل بيانات المشروع في السجل الموحد'
                : 'Edit Registry Project Record'
              : isAr
                ? 'إضافة مشروع هندسي جديد'
                : 'Create New Engineering Project'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'رقم المشروع (بلدية الشارقة)' : 'Municipality Project No.'}
              </label>
              <input
                required
                value={projectNumber}
                onChange={(e) => {
                  setProjectNumber(e.target.value);
                  if (!initialProject) setCode(`SHJ-${e.target.value}`);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'إجازة البناء' : 'Building Permit No.'}
              </label>
              <input
                required
                value={permitNumber}
                onChange={(e) => setPermitNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'وصف المشروع (بالعربية)' : 'Project Description (Arabic)'}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مكتب + سور حسب التصميم المعتمد' : 'Arabic project description'}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'وصف المشروع (بالإنجليزية)' : 'Project Description (English)'}
              </label>
              <input
                required
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="Office + Boundary Wall — Al Madam"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'الشركة المقاولة' : 'Contracting Company'}
              </label>
              <select
                value={contractorBranch}
                onChange={(e) => setContractorBranch(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="واحة المدام لمقاولات البناء ذ.م.م">
                  واحة المدام لمقاولات البناء ذ.م.م (601364)
                </option>
                <option value="بناء الابتكار لمقاولات البناء">
                  بناء الابتكار لمقاولات البناء (916335)
                </option>
                <option value="مشترك">مشترك (916335 / 601364)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'الاستشاري' : 'Consultant Office'}
              </label>
              <input
                value={consultantOffice}
                onChange={(e) => setConsultantOffice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'اسم المهندس' : 'Engineer Name'}
              </label>
              <input
                value={residentEngineer}
                onChange={(e) => setResidentEngineer(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'رقم البطاقة' : 'Engineer Card No.'}
              </label>
              <input
                value={engineerCardNo}
                onChange={(e) => setEngineerCardNo(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'نوع المشروع' : 'Project Type'}
              </label>
              <select
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectType)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((t) => (
                  <option key={t} value={t}>
                    {PROJECT_TYPE_LABELS[t][lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'الحالة في السجل البلدي' : 'Municipal Status'}
              </label>
              <select
                value={municipalStatusLabel}
                onChange={(e) => {
                  const lbl = e.target.value;
                  setMunicipalStatusLabel(lbl);
                  if (lbl === 'موقوف') setStatus('suspended');
                  else if (lbl === 'منجز') setStatus('completed');
                  else if (lbl.startsWith('قائم')) setStatus('under_construction');
                  else setStatus('permitting');
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="قائم">قائم</option>
                <option value="مبدئي">مبدئي</option>
                <option value="موقوف">موقوف</option>
                <option value="تغير">تغير</option>
                <option value="قائم / تغير">قائم / تغير</option>
                <option value="منجز">منجز</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'التصنيف التنفيذي' : 'Execution Status'}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {PROJECT_STATUS_LABELS[s][lang]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'الميزانية التقديرية (د.إ)' : 'Approved Budget (AED)'}
                {financialEditLocked && initialProject ? (
                  <span className="ms-2 text-[#F59E0B]">
                    ({isAr ? 'مقفل من المدير' : 'Locked'})
                  </span>
                ) : null}
              </label>
              <input
                type="number"
                min={0}
                disabled={Boolean(financialEditLocked && initialProject)}
                value={approvedBudget}
                onChange={(e) => setApprovedBudget(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'رقم القطعة (GIS)' : 'Plot Number'}
              </label>
              <input
                value={plotNumber}
                onChange={(e) => setPlotNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'مساحة الأرض (م²)' : 'Plot Area (m²)'}
              </label>
              <input
                type="number"
                min={50}
                value={plotAreaSqM}
                onChange={(e) => setPlotAreaSqM(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'النطاق الجغرافي' : 'Region Group'}
              </label>
              <select
                value={regionGroup}
                onChange={(e) => setRegionGroup(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                {REGION_GROUPS.map((rg) => (
                  <option key={rg} value={rg}>
                    {rg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {isAr ? 'المنطقة التفصيلية' : 'Area / District'}
              </label>
              <input
                value={sectorName}
                onChange={(e) => setSectorName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-cyan-500/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-cyan-500/25 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-sm font-bold bg-gradient-to-r from-[#00F0FF] to-[#1677FF] text-[#050B18] shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all"
            >
              {isAr ? 'حفظ المشروع' : 'Save Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
