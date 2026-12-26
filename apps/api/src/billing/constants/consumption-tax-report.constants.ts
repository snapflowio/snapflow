/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { CONSUMPTION_TAX_PAYMENT_REFERENCE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';

export const CONSUMPTION_TAX_QUARTER_PATTERN = /^(\d{4})-Q([1-4])$/;

export const CONSUMPTION_TAX_QUARTER_SQL_PATTERN = '^[0-9]{4}-Q[1-4]$';

export const CONSUMPTION_TAX_QUARTER_EXAMPLE = '2026-Q4';

export const MONTHS_PER_QUARTER = 3;

export const CONSUMPTION_TAX_THRESHOLD_WINDOW_MONTHS = 12;

export const CONSUMPTION_TAX_CORRECTION_WINDOW_QUARTERS = 12;

export const CONSUMPTION_TAX_OPEN_RETURN_QUARTERS = 4;

export const CONSUMPTION_TAX_RETURN_DUE_MONTHS = 1;

export const CONSUMPTION_TAX_OBLIGATIONS_REFRESH_SECONDS = SECONDS_PER_HOUR;

export const ConsumptionTaxReturnState = {
	UNFILED: 'unfiled',
	UNPAID: 'unpaid',
} as const;

export type ConsumptionTaxReturnState =
	(typeof ConsumptionTaxReturnState)[keyof typeof ConsumptionTaxReturnState];

export const CONSUMPTION_TAX_REPORT_FILENAME_PREFIX =
	'snapflow-consumption-tax';

export const CONSUMPTION_TAX_REPORT_PROVISIONAL_SUFFIX = '-provisional';

export const CONSUMPTION_TAX_REPORT_CONTENT_TYPE = 'text/csv; charset=utf-8';

export const CONSUMPTION_TAX_CSV_COLUMN = {
	SECTION: 'Section',
	PERIOD: 'Period',
	COUNTRY: 'Country',
	REGION: 'Region',
	RATE: 'VAT rate (basis points)',
	NET: 'Net (micro-USD)',
	TAX: 'VAT (micro-USD)',
	CUSTOMERS: 'Customers',
} as const;

export const CONSUMPTION_TAX_REMITTANCE = {
	LOCK_KEY: 'consumption-tax-remittance',
	PAYMENT_REFERENCE_MAX_LENGTH: CONSUMPTION_TAX_PAYMENT_REFERENCE_MAX_LENGTH,
	NOTE_MAX_LENGTH: ADMIN_NOTE_MAX_LENGTH,
} as const;

export const ConsumptionTaxRemittanceErrorCode = {
	PERIOD_OPEN: 'consumption_tax_period_open',
	PERIOD_UNFILED: 'consumption_tax_period_unfiled',
	NOT_FOUND: 'consumption_tax_remittance_not_found',
	NOT_REVERSIBLE: 'consumption_tax_remittance_not_reversible',
	REFERENCE_REUSED: 'consumption_tax_remittance_reference_reused',
	EXCEEDS_DUE: 'consumption_tax_remittance_exceeds_due',
} as const;

export type ConsumptionTaxRemittanceErrorCode =
	(typeof ConsumptionTaxRemittanceErrorCode)[keyof typeof ConsumptionTaxRemittanceErrorCode];

export const CONSUMPTION_TAX_CSV_SECTION = {
	TAXED: 'VAT charged',
	CORRECTION: 'Corrections to earlier quarters',
	UNTAXED: 'Consumer revenue without VAT',
} as const;
