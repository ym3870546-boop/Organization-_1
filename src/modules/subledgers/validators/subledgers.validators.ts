import { z } from 'zod';
import {
  formatDecimal4,
  MonetaryPrecisionError,
  parseDecimal4,
} from '../../accounting/utils/money.ts';
import { decimalNonNegSchema, uuidSchema } from '../../accounting/validators/accounting.validators.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TRN_RE = /^[0-9]{15}$/;

export const decimalPositiveSchema = z
  .string({ message: 'Monetary amount must be provided as a decimal string.' })
  .transform((val, ctx) => {
    try {
      const scaled = parseDecimal4(val);
      if (scaled <= 0n) {
        ctx.addIssue({ code: 'custom', message: 'Monetary amount must be strictly greater than zero.' });
        return z.NEVER;
      }
      return formatDecimal4(scaled);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        message: err instanceof MonetaryPrecisionError ? err.message : 'Invalid decimal amount.',
      });
      return z.NEVER;
    }
  });

export const ratePctSchema = z
  .string({ message: 'Percentage must be provided as a decimal string.' })
  .transform((val, ctx) => {
    try {
      const scaled = parseDecimal4(val);
      if (scaled < 0n || scaled > 1_000_000n) {
        ctx.addIssue({ code: 'custom', message: 'Percentage must be between 0 and 100.' });
        return z.NEVER;
      }
      return formatDecimal4(scaled);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        message: err instanceof MonetaryPrecisionError ? err.message : 'Invalid percentage string.',
      });
      return z.NEVER;
    }
  });

export const createCounterpartySchema = z.object({
  counterpartyCode: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z_-]{2,32}$/, 'Counterparty code must be 2–32 alphanumeric/dash characters.'),
  counterpartyType: z.enum(['CLIENT', 'SUBCONTRACTOR', 'SUPPLIER', 'CONSULTANT']),
  nameAr: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().min(1).max(200),
  trnNumber: z.string().trim().regex(TRN_RE, 'UAE TRN must be exactly 15 digits.').nullable().optional(),
  controlAccountId: uuidSchema,
  retentionAccountId: uuidSchema.nullable().optional(),
  defaultRetentionPct: ratePctSchema.optional().default('0.0000'),
  paymentTermsDays: z.number().int().min(0).max(365).optional().default(30),
  email: z.string().trim().email().max(254).nullable().optional(),
  phone: z.string().trim().min(3).max(40).nullable().optional(),
});

export const updateCounterpartySchema = z
  .object({
    nameAr: z.string().trim().min(1).max(200).optional(),
    nameEn: z.string().trim().min(1).max(200).optional(),
    trnNumber: z.string().trim().regex(TRN_RE, 'UAE TRN must be exactly 15 digits.').nullable().optional(),
    defaultRetentionPct: ratePctSchema.optional(),
    paymentTermsDays: z.number().int().min(0).max(365).optional(),
    email: z.string().trim().email().max(254).nullable().optional(),
    phone: z.string().trim().min(3).max(40).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one updatable counterparty field must be provided.',
  });

export const createArInvoiceSchema = z
  .object({
    clientId: uuidSchema,
    invoiceNumber: z.string().trim().min(2).max(64),
    projectRef: z.string().trim().max(128).nullable().optional(),
    issueDate: z.string().trim().regex(ISO_DATE_RE, 'issueDate must be YYYY-MM-DD.'),
    dueDate: z.string().trim().regex(ISO_DATE_RE, 'dueDate must be YYYY-MM-DD.'),
    grossCertifiedAed: decimalPositiveSchema,
    advanceRecoveryAed: decimalNonNegSchema.optional().default('0.0000'),
    retentionHeldAed: decimalNonNegSchema.optional().default('0.0000'),
    vatRatePct: ratePctSchema.optional().default('5.0000'),
    description: z.string().trim().min(1).max(500),
    arAccountId: uuidSchema.optional(),
    revenueAccountId: uuidSchema.optional(),
    retentionAccountId: uuidSchema.nullable().optional(),
    vatAccountId: uuidSchema.nullable().optional(),
    advanceAccountId: uuidSchema.nullable().optional(),
  })
  .refine((d) => d.issueDate <= d.dueDate, {
    message: 'issueDate must be on or before dueDate.',
  });

export const createApBillSchema = z
  .object({
    vendorId: uuidSchema,
    billNumber: z.string().trim().min(2).max(64),
    supplierInvoiceNo: z.string().trim().min(1).max(128),
    projectRef: z.string().trim().max(128).nullable().optional(),
    billDate: z.string().trim().regex(ISO_DATE_RE, 'billDate must be YYYY-MM-DD.'),
    dueDate: z.string().trim().regex(ISO_DATE_RE, 'dueDate must be YYYY-MM-DD.'),
    grossAmountAed: decimalPositiveSchema,
    retentionHeldAed: decimalNonNegSchema.optional().default('0.0000'),
    vatRatePct: ratePctSchema.optional().default('5.0000'),
    description: z.string().trim().min(1).max(500),
    expenseAccountId: uuidSchema.optional(),
    apAccountId: uuidSchema.optional(),
    retentionAccountId: uuidSchema.nullable().optional(),
    vatInputAccountId: uuidSchema.nullable().optional(),
  })
  .refine((d) => d.billDate <= d.dueDate, {
    message: 'billDate must be on or before dueDate.',
  });

export const postSubledgerDocSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

export const releaseRetentionSchema = z.object({
  releaseDate: z.string().trim().regex(ISO_DATE_RE, 'releaseDate must be YYYY-MM-DD.'),
  releaseAmountAed: decimalPositiveSchema,
  referenceNo: z.string().trim().min(1).max(128),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});

export const createPaymentSchema = z.object({
  direction: z.enum(['RECEIPT', 'DISBURSEMENT']),
  paymentNumber: z.string().trim().min(2).max(64),
  counterpartyId: uuidSchema,
  bankAccountId: uuidSchema,
  paymentDate: z.string().trim().regex(ISO_DATE_RE, 'paymentDate must be YYYY-MM-DD.'),
  paymentMethod: z.enum(['BANK_TRANSFER', 'CHEQUE', 'CASH', 'WPS']),
  referenceNo: z.string().trim().min(1).max(128),
  amountAed: decimalPositiveSchema,
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
  description: z.string().trim().min(1).max(500),
  allocations: z
    .array(
      z.object({
        documentId: uuidSchema,
        allocatedAed: decimalPositiveSchema,
      })
    )
    .max(100)
    .optional()
    .default([]),
});

export const importBankStatementSchema = z.object({
  bankAccountId: uuidSchema,
  lines: z
    .array(
      z
        .object({
          statementDate: z.string().trim().regex(ISO_DATE_RE, 'statementDate must be YYYY-MM-DD.'),
          bankRef: z.string().trim().min(1).max(128),
          description: z.string().trim().min(1).max(500),
          depositAed: decimalNonNegSchema.optional().default('0.0000'),
          withdrawalAed: decimalNonNegSchema.optional().default('0.0000'),
          statementBalanceAed: z
            .string()
            .transform((val, ctx) => {
              try {
                return formatDecimal4(parseDecimal4(val));
              } catch {
                ctx.addIssue({ code: 'custom', message: 'Invalid statementBalanceAed string.' });
                return z.NEVER;
              }
            })
            .nullable()
            .optional(),
        })
        .superRefine((line, ctx) => {
          const dep = parseDecimal4(line.depositAed);
          const wth = parseDecimal4(line.withdrawalAed);
          if ((dep > 0n && wth > 0n) || (dep === 0n && wth === 0n)) {
            ctx.addIssue({
              code: 'custom',
              message: 'Bank statement line must have either positive depositAed or positive withdrawalAed.',
            });
          }
        })
    )
    .min(1)
    .max(500),
});

export const reconcileBankStatementSchema = z.object({
  statementLineId: uuidSchema,
  journalLineId: uuidSchema,
});
