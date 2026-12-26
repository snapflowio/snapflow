/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { STORAGE_FREE_GIB } from '@snapflow/schemas/billing/constants/storage-allowance.constants';
import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { BYTES_PER_GIBIBYTE } from '../../marketplace/constants/pricing.constants';

export const SandboxBillingState = {
	PENDING: 'pending',
	ACTIVE: 'active',
} as const;

export type SandboxBillingState =
	(typeof SandboxBillingState)[keyof typeof SandboxBillingState];

export const BillingEvidenceStatus = {
	PENDING: 'pending',
	CORROBORATED: 'corroborated',
} as const;

export type BillingEvidenceStatus =
	(typeof BillingEvidenceStatus)[keyof typeof BillingEvidenceStatus];

export const BILLING_EVIDENCE_HOLD_REALERT = {
	HOURS: 24,
	CLAIM_KEY: 'billing-evidence-hold-realert',
} as const;

export const MISSING_RECEIPTS_ALERT_MILLISECONDS = BigInt(
	5 * MILLISECONDS_PER_MINUTE
);

export const BillingAdjustmentKind = {
	CREDIT: 'credit',
	DEBIT: 'debit',
} as const;

export type BillingAdjustmentKind =
	(typeof BillingAdjustmentKind)[keyof typeof BillingAdjustmentKind];

export const BillingBeneficiaryKind = {
	HOST_ORGANIZATION: 'host_organization',
} as const;

export type BillingBeneficiaryKind =
	(typeof BillingBeneficiaryKind)[keyof typeof BillingBeneficiaryKind];

export const AccountFundingState = {
	HEALTHY: 'healthy',
	WARNING: 'warning',
	RESTRICTED: 'restricted',
} as const;

export type AccountFundingState =
	(typeof AccountFundingState)[keyof typeof AccountFundingState];

export const BillingAdmissionBlocker = {
	FUNDING_REQUIRED: 'funding_required',
	FUNDING_EXHAUSTED: 'funding_exhausted',
	MONTHLY_BUDGET_EXHAUSTED: 'monthly_budget_exhausted',
	AUTOMATIC_PAYMENTS_REQUIRED: 'automatic_payments_required',
} as const;

export type BillingAdmissionBlocker =
	(typeof BillingAdmissionBlocker)[keyof typeof BillingAdmissionBlocker];

export const BillingBudgetMode = {
	ALERT: 'alert',
	BLOCK_NEW: 'block_new',
} as const;

export type BillingBudgetMode =
	(typeof BillingBudgetMode)[keyof typeof BillingBudgetMode];

export const DEFAULT_BUDGET_MODE = BillingBudgetMode.BLOCK_NEW;

export const BillingForecastConfidence = {
	LIMITED: 'limited',
	DEVELOPING: 'developing',
	MATURE: 'mature',
} as const;

export type BillingForecastConfidence =
	(typeof BillingForecastConfidence)[keyof typeof BillingForecastConfidence];

export const BillingExportFormat = {
	CSV: 'csv',
	JSON: 'json',
} as const;

export type BillingExportFormat =
	(typeof BillingExportFormat)[keyof typeof BillingExportFormat];

export const BillingLedgerSide = {
	DEBIT: 'debit',
	CREDIT: 'credit',
} as const;

export type BillingLedgerSide =
	(typeof BillingLedgerSide)[keyof typeof BillingLedgerSide];

export const BillingLedgerAccountCode = {
	ESCROW_CUSTOMER_FREE: 'escrow_customer_free',
	ESCROW_CUSTOMER_PENDING: 'escrow_customer_pending',
	RECEIVABLE_UNCOLLECTED: 'receivable_uncollected',
	REVENUE: 'revenue',
	CONSUMPTION_TAX_PAYABLE: 'consumption_tax_payable',
	REFUNDS: 'refunds',
	BAD_DEBT: 'bad_debt',
	SUPPLIER_COST: 'supplier_cost',
	SUPPLIER_ACCRUED: 'supplier_accrued',
	SUPPLIER_POSTED: 'supplier_posted',
	PAYOUTS_POOL: 'payouts_pool',
	TREASURY_WALLET: 'treasury_wallet',
	BLOCKED_PROPERTY_PAYABLE: 'blocked_property_payable',
	BLOCKED_PROPERTY_WALLET: 'blocked_property_wallet',
	PLATFORM_QUALIFICATION_EXPENSE: 'platform_qualification_expense',
} as const;

export type BillingLedgerAccountCode =
	(typeof BillingLedgerAccountCode)[keyof typeof BillingLedgerAccountCode];

export const BILLING_LEDGER_NORMAL_SIDE: Readonly<
	Record<BillingLedgerAccountCode, BillingLedgerSide>
> = {
	[BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.REVENUE]: BillingLedgerSide.CREDIT,
	[BillingLedgerAccountCode.CONSUMPTION_TAX_PAYABLE]: BillingLedgerSide.CREDIT,
	[BillingLedgerAccountCode.REFUNDS]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.BAD_DEBT]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.SUPPLIER_COST]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.SUPPLIER_ACCRUED]: BillingLedgerSide.CREDIT,
	[BillingLedgerAccountCode.SUPPLIER_POSTED]: BillingLedgerSide.CREDIT,
	[BillingLedgerAccountCode.PAYOUTS_POOL]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.TREASURY_WALLET]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.BLOCKED_PROPERTY_PAYABLE]: BillingLedgerSide.CREDIT,
	[BillingLedgerAccountCode.BLOCKED_PROPERTY_WALLET]: BillingLedgerSide.DEBIT,
	[BillingLedgerAccountCode.PLATFORM_QUALIFICATION_EXPENSE]:
		BillingLedgerSide.DEBIT,
};

export const BillingLedgerOwnerKind = {
	ORGANIZATION: 'organization',
	PLATFORM: 'platform',
} as const;

export type BillingLedgerOwnerKind =
	(typeof BillingLedgerOwnerKind)[keyof typeof BillingLedgerOwnerKind];

export const BYTES_PER_GIGABYTE = 1_000_000_000;

export const STORAGE_FREE_BYTES = BigInt(STORAGE_FREE_GIB) * BYTES_PER_GIBIBYTE;
export const STORAGE_BACKFILL_HOURS = 72;

export const BILLING_LEDGER_PLATFORM_OWNER = 'snapflow';
export const BILLING_LEDGER_PURGED_OWNER = 'purged';
export const BILLING_LEDGER_CURRENCY = 'USD' as const;

export const BillingLedgerSourceType = {
	LINE_USAGE: 'billing_line_usage',
	QUALIFICATION_CREDIT: 'qualification_credit',
	ESCROW_DEPOSIT: 'escrow_deposit',
	ESCROW_WITHDRAWAL: 'escrow_withdrawal',
	ESCROW_CLAIM: 'escrow_claim',
	ESCROW_WITHDRAWAL_REQUEST: 'escrow_withdrawal_request',
	STORAGE_CHARGE: 'storage_charge',
	CUSTOMER_REFUND: 'customer_refund',
	EARNINGS_POSTING: 'earnings_posting',
	EARNINGS_REDUCTION: 'earnings_reduction',
	HOST_WITHDRAWAL: 'host_withdrawal',
	MARGIN_WITHDRAWAL: 'margin_withdrawal',
	UNCOLLECTED_WRITE_OFF: 'uncollected_write_off',
	UNPOSTED_SUPPLY_RELEASE: 'unposted_supply_release',
	SUPPLY_ACCRUAL_RESTORE: 'supply_accrual_restore',
	BLOCKED_PROPERTY: 'blocked_property',
	BLOCKED_PROPERTY_RELEASE: 'blocked_property_release',
	CONSUMPTION_TAX_REMITTANCE: 'consumption_tax_remittance',
	BALANCE_BROUGHT_FORWARD: 'balance_brought_forward',
} as const;

export const BillingLedgerDescriptionCode = {
	USAGE_CHARGED: 'usage_charged',
	QUALIFICATION_CREDIT_GRANTED: 'qualification_credit_granted',
	ESCROW_DEPOSITED: 'escrow_deposited',
	ESCROW_WITHDRAWN: 'escrow_withdrawn',
	ESCROW_CLAIMED: 'escrow_claimed',
	ESCROW_WITHDRAWAL_REQUESTED: 'escrow_withdrawal_requested',
	ESCROW_WITHDRAWAL_CANCELLED: 'escrow_withdrawal_cancelled',
	STORAGE_CHARGED: 'storage_charged',
	CUSTOMER_REFUNDED: 'customer_refunded',
	EARNINGS_POSTED: 'earnings_posted',
	EARNINGS_REDUCED: 'earnings_reduced',
	HOST_WITHDRAWN: 'host_withdrawn',
	MARGIN_WITHDRAWN: 'margin_withdrawn',
	UNCOLLECTED_WRITTEN_OFF: 'uncollected_written_off',
	UNPOSTED_SUPPLY_RELEASED: 'unposted_supply_released',
	SUPPLY_ACCRUAL_RESTORED: 'supply_accrual_restored',
	PROPERTY_BLOCKED: 'property_blocked',
	BLOCKED_PROPERTY_RELEASED: 'blocked_property_released',
	CONSUMPTION_TAX_REMITTED: 'consumption_tax_remitted',
	CONSUMPTION_TAX_REMITTANCE_REVERSED: 'consumption_tax_remittance_reversed',
	BALANCE_BROUGHT_FORWARD: 'balance_brought_forward',
} as const;

export const BILLING_NUMERIC_PRECISION = {
	MONEY: 40,
} as const;

export const BILLING_NUMERIC_SCALE = {
	MONEY: 0,
} as const;

export const BILLING_COLUMN_LENGTH = {
	EVIDENCE_DIGEST: 64,
} as const;

export const BILLING_USAGE_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

export const BILLING_MONTHLY_SPEND_QUERY = {
	minimumMonths: 1,
	defaultMonths: 6,
	maximumMonths: 24,
} as const;

export const SANDBOX_RESOURCE_SKU = 'sandbox';
export const VOLUME_RESOURCE_SKU = 'volume';
export const BILLING_EXPORT_FOCUS_VERSION = '1.2';
export const DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS = 8_000;
export const MINIMUM_BUDGET_WARNING_THRESHOLD_BASIS_POINTS = 1;

export const BillingLineSourceType = {
	WORKLOAD_USAGE_PERIOD: 'workload_usage_period',
	VOLUME_USAGE_PERIOD: 'volume_usage_period',
} as const;

export type BillingLineSourceType =
	(typeof BillingLineSourceType)[keyof typeof BillingLineSourceType];

export const BillingLineCategory = {
	COMPUTE: 'compute',
	STORAGE: 'storage',
} as const;

export type BillingLineCategory =
	(typeof BillingLineCategory)[keyof typeof BillingLineCategory];

export const EVIDENCE_QUARANTINED = 'evidence_quarantined';

export const BillingAdjustmentReasonCode = {
	USAGE_ATTESTATION_SHORTFALL: 'usage_attestation_shortfall',
	EVIDENCE_QUARANTINED,
	EARLY_SESSION_FAILURE: 'early_session_failure',
} as const;

export type BillingAdjustmentReasonCode =
	(typeof BillingAdjustmentReasonCode)[keyof typeof BillingAdjustmentReasonCode];

export const BillingReconciliationReason = {
	PARTIALLY_ATTESTED: 'usage_partially_attested',
	UNATTESTED: 'usage_unattested',
	EVIDENCE_QUARANTINED,
} as const;

export type BillingReconciliationReason =
	(typeof BillingReconciliationReason)[keyof typeof BillingReconciliationReason];

export const BILLING_EVIDENCE_RETENTION = {
	batchSize: 1_000,
	maximumBatches: 100,
	maximumPlacementsPerRun: 5_000,
	volumeReadingHours: 24,
} as const;

export const VOLUME_USAGE = {
	METERING_JOB: 'meter-volume-usage',
	RECONCILIATION_JOB: 'reconcile-volume-usage-evidence',
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
	BATCH_SIZE: 100,
	MAXIMUM_READINGS: 500,
} as const;
