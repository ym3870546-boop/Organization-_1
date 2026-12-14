import type { AccountType, NormalBalance } from '../types/accounting.types.ts';

export interface StandardCoaTemplateItem {
  accountCode: string;
  nameAr: string;
  nameEn: string;
  accountType: AccountType;
  normalBalance: NormalBalance;
  isControl: boolean;
}

/**
 * Standard UAE IFRS Construction Chart of Accounts (zero opening balances).
 * Includes Phase 1B core controls plus Phase 1B Audit Section 4.2 construction/UAE additions
 * (accumulated depreciation, ECL allowance, PDCs, WPS clearing, subcontractor AP/retention splits,
 * RCM VAT, non-recoverable VAT, and IAS 12 deferred tax accounts).
 */
export const UAE_STANDARD_CONSTRUCTION_COA: ReadonlyArray<StandardCoaTemplateItem> = [
  // 1000-1999 Assets
  { accountCode: '1010', nameAr: 'النقدية في الصندوق', nameEn: 'Cash on Hand', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '1020', nameAr: 'حسابات البنوك التشغيلية (درهم)', nameEn: 'Operating Bank Accounts (AED)', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1030', nameAr: 'ودائع الضمان والاعتمادات البنكية', nameEn: 'Escrow & Guarantee Margin Deposits', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '1040', nameAr: 'شيكات مؤجلة برسم التحصيل', nameEn: 'Post-Dated Cheques (PDC) Receivable', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1100', nameAr: 'الذمم المدينة — العملاء', nameEn: 'Accounts Receivable — Clients', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1110', nameAr: 'محتجزات الضمان المدينة — قصيرة الأجل', nameEn: 'Retention Receivable — Current', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1115', nameAr: 'محتجزات الضمان المدينة — طويلة الأجل', nameEn: 'Retention Receivable — Non-Current', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1120', nameAr: 'أصول العقود — أعمال تحت التنفيذ غير مفوترة', nameEn: 'Contract Asset (Unbilled WIP)', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1130', nameAr: 'دفعات مقدمة للموردين والمقاولين', nameEn: 'Advances Paid to Subcontractors & Suppliers', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '1140', nameAr: 'ضريبة المدخلات القابلة للاسترداد', nameEn: 'Input VAT Recoverable', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: true },
  { accountCode: '1190', nameAr: 'مخصص خسائر الائتمان المتوقعة (IFRS 9)', nameEn: 'Allowance for Expected Credit Losses — AR & Retentions', accountType: 'ASSET', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '1200', nameAr: 'مخزون المواد بالمواقع', nameEn: 'Site Materials Inventory', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '1500', nameAr: 'الآلات والمعدات الإنشائية', nameEn: 'Plant, Machinery & Equipment', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '1590', nameAr: 'مجمع إهلاك الآلات والمعدات', nameEn: 'Accumulated Depreciation — Plant, Machinery & Equipment', accountType: 'ASSET', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '1600', nameAr: 'أصول ضريبية مؤجلة (IAS 12)', nameEn: 'Deferred Tax Asset (IAS 12)', accountType: 'ASSET', normalBalance: 'DEBIT', isControl: false },

  // 2000-2999 Liabilities
  { accountCode: '2010', nameAr: 'الذمم الدائنة — الموردون', nameEn: 'Accounts Payable — Vendors & Suppliers', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2012', nameAr: 'الذمم الدائنة — مقاولي الباطن المعتمدين', nameEn: 'Accounts Payable — Subcontractors Certified', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2015', nameAr: 'أوراق دفع وشيكات مؤجلة صادرة', nameEn: 'Post-Dated Cheques (PDC) Payable', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2020', nameAr: 'محتجزات ضمان مقاولي الباطن — قصيرة الأجل', nameEn: 'Subcontractor Retention Payable — Current', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2025', nameAr: 'محتجزات ضمان مقاولي الباطن — طويلة الأجل', nameEn: 'Subcontractor Retention Payable — Non-Current', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2030', nameAr: 'مصاريف مشاريع مستحقة', nameEn: 'Accrued Project Costs', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '2035', nameAr: 'مصاريف مستحقة للإدارة والإجازات والتذاكر', nameEn: 'Accrued Head Office Expenses, Leave & Ticket Benefits', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '2040', nameAr: 'حساب مقاصة رواتب نظام حماية الأجور (WPS)', nameEn: 'WPS Payroll Clearing Payable', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2100', nameAr: 'دفعات مقدمة من العملاء', nameEn: 'Client Advance Payments Received', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2110', nameAr: 'التزامات العقود — فواتير زائدة عن الإنجاز', nameEn: 'Contract Liability (Overbillings)', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2200', nameAr: 'ضريبة المخرجات المستحقة', nameEn: 'Output VAT Payable', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2205', nameAr: 'ضريبة القيمة المضافة بالاحتساب العكسي (RCM)', nameEn: 'Reverse Charge Mechanism (RCM) VAT Clearing', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2210', nameAr: 'صافي ضريبة القيمة المضافة المستحقة', nameEn: 'Net VAT Payable / Clearing', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2250', nameAr: 'مخصص ضريبة الشركات الإماراتية', nameEn: 'UAE Corporate Tax Provision Payable', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: true },
  { accountCode: '2260', nameAr: 'التزامات ضريبية مؤجلة (IAS 12)', nameEn: 'Deferred Tax Liability (IAS 12)', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '2300', nameAr: 'مخصص مكافأة نهاية الخدمة', nameEn: 'End-of-Service Benefits Provision', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '2310', nameAr: 'مخصص ضمان فترة الصيانة والعيوب (DLP)', nameEn: 'Defects Liability Period (DLP) Warranty Provision', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '2400', nameAr: 'تسهيلات وتمويل المشاريع', nameEn: 'Project Performance Loans & Facilities', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '2410', nameAr: 'تسهيلات السحب على المكشوف', nameEn: 'Bank Overdraft Facility', accountType: 'LIABILITY', normalBalance: 'CREDIT', isControl: false },

  // 3000-3999 Equity
  { accountCode: '3010', nameAr: 'رأس المال', nameEn: 'Share Capital', accountType: 'EQUITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '3020', nameAr: 'الاحتياطي القانوني', nameEn: 'Statutory Reserve', accountType: 'EQUITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '3100', nameAr: 'الأرباح المبقاة', nameEn: 'Retained Earnings', accountType: 'EQUITY', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '3200', nameAr: 'جاري الشركاء / المسحوبات', nameEn: 'Owner Current Account / Drawings', accountType: 'EQUITY', normalBalance: 'CREDIT', isControl: false },

  // 4000-4999 Revenue
  { accountCode: '4010', nameAr: 'إيرادات عقود المقاولات', nameEn: 'Construction Contract Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '4020', nameAr: 'إيرادات الأوامر التغييرية المعتمدة', nameEn: 'Approved Variation Order Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', isControl: false },
  { accountCode: '4030', nameAr: 'إيرادات الاستشارات والخدمات الهندسية', nameEn: 'Engineering & Consultancy Fee Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', isControl: false },

  // 5000-5999 Direct Project Costs (COGS)
  { accountCode: '5010', nameAr: 'تكلفة المواد المباشرة للمشاريع', nameEn: 'Direct Project Materials', accountType: 'COGS', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '5020', nameAr: 'أجور العمالة الميدانية المباشرة', nameEn: 'Direct Site Labor & EOSB Allocation', accountType: 'COGS', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '5030', nameAr: 'أعمال مقاولي الباطن', nameEn: 'Subcontractor Works', accountType: 'COGS', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '5040', nameAr: 'استئجار المعدات والوقود', nameEn: 'Equipment Hire & Fuel', accountType: 'COGS', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '5050', nameAr: 'المصاريف التمهيدية وتجهيز الموقع', nameEn: 'Site Overheads & Preliminaries', accountType: 'COGS', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '5090', nameAr: 'مخصص خسائر العقود المتوقعة (IAS 37)', nameEn: 'Provision for Onerous Contracts', accountType: 'COGS', normalBalance: 'DEBIT', isControl: false },

  // 6000-6999 Operating Expenses (OPEX)
  { accountCode: '6010', nameAr: 'رواتب الإدارة والمكتب الرئيسي', nameEn: 'Head Office Salaries & EOSB', accountType: 'OPEX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '6020', nameAr: 'إيجار ومرافق المكتب الرئيسي', nameEn: 'Office Rent & Utilities', accountType: 'OPEX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '6030', nameAr: 'أنظمة BIM وتقنية المعلومات', nameEn: 'Software, BIM & IT', accountType: 'OPEX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '6040', nameAr: 'الأتعاب المهنية والتدقيق', nameEn: 'Professional & Audit Fees', accountType: 'OPEX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '6050', nameAr: 'تطوير الأعمال والمناقصات', nameEn: 'Business Development & Tendering', accountType: 'OPEX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '6090', nameAr: 'الإهلاك والاستهلاك', nameEn: 'Depreciation & Amortization', accountType: 'OPEX', normalBalance: 'DEBIT', isControl: false },

  // 7000-7999 Finance & Tax
  { accountCode: '7010', nameAr: 'رسوم البنوك وخطابات الضمان', nameEn: 'Bank Charges & LC/LG Facility Fees', accountType: 'FINANCE_TAX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '7020', nameAr: 'مصروفات التمويل والفوائد', nameEn: 'Finance & Interest Expense', accountType: 'FINANCE_TAX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '7050', nameAr: 'ضريبة مدخلات غير قابلة للاسترداد', nameEn: 'Non-Recoverable / Blocked Input VAT', accountType: 'FINANCE_TAX', normalBalance: 'DEBIT', isControl: false },
  { accountCode: '7900', nameAr: 'مصروف ضريبة الشركات', nameEn: 'Corporate Tax Expense', accountType: 'FINANCE_TAX', normalBalance: 'DEBIT', isControl: false },
];
