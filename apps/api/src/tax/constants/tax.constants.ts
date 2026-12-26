/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { TAX_YEAR_CHANGED_ERROR_CODE } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { MICRO_USD_PER_USD } from '../../common/constants/money.constants';
import { InformationReturn } from '../enums/information-return.enum';

export const TAX_FORM_REQUEST_MICRO_USD =
	BigInt(PUBLIC_PRICING.HOST_TAX_FORM_REQUEST_USD) * MICRO_USD_PER_USD;

export const TAX_REPORTING_THRESHOLD_MICRO_USD = 2_000_000_000n;

export const W8_VALIDITY_YEARS = 3;

export const TAX_RECORD_RETENTION_YEARS = 4;

export const DEFAULT_INFORMATION_RETURN = InformationReturn.MISC;

export const TAX_HOLD_MARGIN_MICRO_USD = 1n;

export const TAX_THRESHOLD_JOB = {
	NAME: 'tax-threshold',
	EXPRESSION: CronExpression.EVERY_DAY_AT_4AM,
	LEASE_SECONDS: 30 * SECONDS_PER_MINUTE,
} as const;

export const TAX_RECORD_PURGE_JOB = {
	NAME: 'tax-record-purge',
	EXPRESSION: CronExpression.EVERY_DAY_AT_5AM,
	LEASE_SECONDS: 10 * SECONDS_PER_MINUTE,
} as const;

export const TAX_ROUTE = {
	HOST: 'host/tax-profile',
	ADMIN: 'admin/tax',
} as const;

export const TAX_DOCUMENT_CONTENT_TYPE = {
	PDF: 'application/pdf',
	CSV: 'text/csv; charset=utf-8',
} as const;

export const IRIS_CSV_MAX_RECORDS = 250;

export const PAPER_COPY_MAX_RECIPIENTS = 100;

export const TAX_YEAR_CLOSE_DAY = 15;

export const LAST_TAX_YEAR = 9999;

export const TIN_REVEAL = {
	FULL_MINIMUM_LENGTH: 8,
	SHORT_CHARACTERS: 2,
} as const;

export const EMPLOYER_ID_PREFIX_DIGITS = 2;

export const TaxErrorCode = {
	PROFILE_NOT_FOUND: 'tax_profile_not_found',
	NOT_SIGNED: 'tax_form_not_signed',
	YEAR_NOT_FOUND: 'tax_year_not_found',
	YEAR_OPEN: 'tax_year_open',
	YEAR_CHANGED: TAX_YEAR_CHANGED_ERROR_CODE,
	RETURN_FILED: 'tax_return_filed',
	RETURN_NOT_FILED: 'tax_return_not_filed',
	CORRECTION_UNCHANGED: 'tax_correction_unchanged',
	FILING_REFERENCE_UNCHANGED: 'tax_filing_reference_unchanged',
	VOID_FILING_REFERENCE_MISMATCH: 'tax_void_filing_reference_mismatch',
	EXPORT_FILE_NOT_FOUND: 'tax_export_file_not_found',
	RECIPIENT_COPY_UNAVAILABLE: 'tax_recipient_copy_unavailable',
	PAYER_NOT_CONFIGURED: 'tax_payer_not_configured',
	TIN_VAULT_UNAVAILABLE: 'tax_tin_vault_unavailable',
} as const;
