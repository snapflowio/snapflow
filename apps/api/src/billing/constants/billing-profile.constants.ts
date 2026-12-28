/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CONSUMPTION_TAX_RATES } from '@snapflow/schemas/billing/constants/consumption-tax.constants';
import { EU_MEMBER_STATES } from '@snapflow/schemas/billing/constants/customer-type.constants';

export const VIES_CHECK_PATH = '/check-vat-number';

export const VIES_COUNTRY_CODE_OVERRIDES: Readonly<Record<string, string>> = {
	GR: 'EL',
};

export const VAT_NUMBER_SEPARATOR_PATTERN = /[\s.-]/g;

export const UK_COUNTRY_CODE = 'GB';

export const VAT_ID_CHECKED_COUNTRIES: ReadonlySet<string> = new Set([
	...EU_MEMBER_STATES,
	UK_COUNTRY_CODE,
]);

export const CONSUMPTION_TAX_COUNTRIES: readonly string[] = [
	...new Set(CONSUMPTION_TAX_RATES.map(({ country }) => country)),
];

export const UK_VAT_NUMBER = {
	PREFIX_PATTERN: /^(?:GB|XI)/,
	STANDARD_PATTERN: /^\d{9}(?:\d{3})?$/,
	AUTHORITY_PATTERN: /^(?:GD[0-4]\d{2}|HA[5-9]\d{2})$/,
	REGISTRATION_DIGITS: 9,
	CHECK_DIGITS: 2,
	WEIGHTS: [8, 7, 6, 5, 4, 3, 2],
	MODULUS: 97,
	MODULUS_9755_OFFSET: 55,
} as const;

export const HMRC_VAT_CHECK = {
	TOKEN_PATH: '/oauth/token',
	LOOKUP_PATH: '/organisations/vat/check-vat-number/lookup',
	ACCEPT: 'application/vnd.hmrc.2.0+json',
	GRANT_TYPE: 'client_credentials',
	SCOPE: 'read:vat',
	NOT_REGISTERED_CODE: 'NOT_FOUND',
	TOKEN_EXPIRY_MARGIN_SECONDS: 60,
} as const;

export const VAT_ID_RETRY = {
	JOB: 'retry-pending-vat-id-checks',
	BATCH_SIZE: 50,
} as const;

export const VAT_ID_RECHECK_DAYS = 90;

export const VAT_ID_RECHECK_RETRY_HOURS = {
	FIRST: 1,
	LONGEST: 24,
} as const;

export const BILLING_PROFILE_SAVE_ATTEMPTS = 3;

export const BILLING_TAX_EVIDENCE_HISTORY_LIMIT = 100;

export const TAX_ID_MASK = {
	VISIBLE_CHARACTERS: 4,
	CHARACTER: '*',
} as const;
