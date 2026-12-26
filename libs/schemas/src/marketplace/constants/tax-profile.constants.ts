/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export const UNITED_STATES_COUNTRY = 'US';

export const FIRST_TAX_YEAR = 2026;

export const EARLIEST_DATE_OF_BIRTH = '1900-01-01';

export const TAX_EXPORT_DIGEST_HEADER = 'Snapflow-Tax-File-Digest';

export const TAX_EXPORT_DIGEST_PATTERN = /^[0-9a-f]{64}$/;

export const TAX_YEAR_CHANGED_ERROR_CODE = 'tax_year_changed';

export const TAX_PROFILE_LIMITS = {
	NAME: 200,
	CLASSIFICATION: 100,
	ADDRESS_LINE: 200,
	CITY: 100,
	REGION: 100,
	POSTAL_CODE: 32,
	FOREIGN_TIN: 50,
	FOREIGN_TIN_MINIMUM: 5,
	SIGNER_CAPACITY: 100,
	FILING_REFERENCE: 100,
	TIN_LAST_DIGITS: 4,
} as const;

export const TIN_PATTERN = {
	SSN: /^(?!000|666|9\d{2})\d{3}-?(?!00)\d{2}-?(?!0000)\d{4}$/,
	ITIN: /^9\d{2}-?(?:5\d|6[0-5]|7\d|8[0-8]|9[0-24-9])-?\d{4}$/,
	EIN: /^(?!00)\d{2}-?\d{7}$/,
	FOREIGN: new RegExp(
		`^[A-Za-z0-9][A-Za-z0-9 ./-]{${TAX_PROFILE_LIMITS.FOREIGN_TIN_MINIMUM - 1},}$`
	),
	SEPARATORS: /[\s-]/g,
} as const;

export const US_ZIP_CODE_PATTERN = /^\d{5}(?:-\d{4})?$/;

export const US_STATE_CODES = [
	'AL',
	'AK',
	'AZ',
	'AR',
	'CA',
	'CO',
	'CT',
	'DE',
	'DC',
	'FL',
	'GA',
	'HI',
	'ID',
	'IL',
	'IN',
	'IA',
	'KS',
	'KY',
	'LA',
	'ME',
	'MD',
	'MA',
	'MI',
	'MN',
	'MS',
	'MO',
	'MT',
	'NE',
	'NV',
	'NH',
	'NJ',
	'NM',
	'NY',
	'NC',
	'ND',
	'OH',
	'OK',
	'OR',
	'PA',
	'RI',
	'SC',
	'SD',
	'TN',
	'TX',
	'UT',
	'VT',
	'VA',
	'WA',
	'WV',
	'WI',
	'WY',
	'AS',
	'GU',
	'MP',
	'PR',
	'VI',
	'FM',
	'MH',
	'PW',
	'AA',
	'AE',
	'AP',
] as const;

export type UsStateCode = (typeof US_STATE_CODES)[number];
