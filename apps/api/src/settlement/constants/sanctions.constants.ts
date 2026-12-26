/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { SanctionsListSource } from '../enums/sanctions/sanctions-list-source.enum';

export const SANCTIONS_LIST_SYNC = {
	JOB: 'sync-sanctions-list',
	LOCK_TTL_SECONDS: 10 * SECONDS_PER_MINUTE,
	INTERVAL_SECONDS: SECONDS_PER_DAY,
	STALE_SECONDS: 2 * SECONDS_PER_DAY,
	DOWNLOAD_TIMEOUT_MILLISECONDS: 5 * MILLISECONDS_PER_MINUTE,
	RETRY_SECONDS: SECONDS_PER_HOUR,
	RETRY_KEY_PREFIX: 'sanctions:list-retry:',
	MAXIMUM_DROP_FRACTION: 0.5,
	MINIMUM_DROP_ALLOWANCE: 25,
	MAXIMUM_ADDRESS_GAIN_FRACTION: 0.5,
	MAXIMUM_PARTY_GAIN_FRACTION: 0.25,
	MINIMUM_GAIN_ALLOWANCE: 100,
} as const;

export const SANCTIONS_PUBLICATION_DIGEST = {
	FIELD_SEPARATOR: ':',
	ENTRY_SEPARATOR: '\n',
} as const;

export const SANCTIONS_LIST_MINIMUM_RECORDS: Readonly<
	Record<SanctionsListSource, number>
> = {
	[SanctionsListSource.OFAC_SDN]: 1_000,
	[SanctionsListSource.OFAC_CONSOLIDATED]: 50,
	[SanctionsListSource.EU]: 1_000,
	[SanctionsListSource.UK]: 1_000,
	[SanctionsListSource.UN]: 500,
};

export const SANCTIONS_LIST_LABEL: Readonly<
	Record<SanctionsListSource, string>
> = {
	[SanctionsListSource.OFAC_SDN]: 'OFAC SDN list',
	[SanctionsListSource.OFAC_CONSOLIDATED]: 'OFAC consolidated non-SDN list',
	[SanctionsListSource.EU]: 'EU Financial Sanctions Files',
	[SanctionsListSource.UK]: 'UK Sanctions List',
	[SanctionsListSource.UN]: 'UN Security Council consolidated list',
};

export const SANCTIONS_NAME_TOKEN_SEPARATOR = ' ';

export const ISO_ALPHA_2_PATTERN = /^[A-Z]{2}$/;

export const SANCTIONS_LEGAL_SUFFIXES: ReadonlySet<string> = new Set([
	'ag',
	'bv',
	'co',
	'company',
	'corp',
	'corporation',
	'fze',
	'fzco',
	'gmbh',
	'inc',
	'incorporated',
	'jsc',
	'kg',
	'llc',
	'llp',
	'lp',
	'ltd',
	'limited',
	'nv',
	'oao',
	'ojsc',
	'ooo',
	'pjsc',
	'plc',
	'pte',
	'pty',
	'sa',
	'sarl',
	'spa',
	'srl',
	'zao',
]);

export const SANCTIONS_COUNTRY_ALIASES: Readonly<Record<string, string>> = {
	Burma: 'MM',
	'Congo, Democratic Republic of the': 'CD',
	"Democratic People's Republic of Korea": 'KP',
	'Iran (Islamic Republic of)': 'IR',
	'Korea, North': 'KP',
	'Korea, South': 'KR',
	'North Korea': 'KP',
	'Republic of Korea': 'KR',
	'Russian Federation': 'RU',
	'Syrian Arab Republic': 'SY',
	'Venezuela (Bolivarian Republic of)': 'VE',
	"Lao People's Democratic Republic": 'LA',
	'United Republic of Tanzania': 'TZ',
	'Viet Nam': 'VN',
	Türkiye: 'TR',
	'Palestinian Territories': 'PS',
	Crimea: 'UA',
	'United Kingdom': 'GB',
	'United Kingdom of Great Britain and Northern Ireland': 'GB',
	England: 'GB',
	'United States of America': 'US',
	USA: 'US',
	'Antigua and Barbuda': 'AG',
	'Bosnia and Herzegovina': 'BA',
	Bosnia: 'BA',
	'Trinidad and Tobago': 'TT',
	'Saint Kitts and Nevis': 'KN',
	'St Kitts and Nevis': 'KN',
	'Saint Vincent and the Grenadines': 'VC',
	'Saint Lucia': 'LC',
	'The Bahamas': 'BS',
	'The Gambia': 'GM',
	'Cabo Verde': 'CV',
	'Comoros Islands': 'KM',
	Congo: 'CG',
	'Congo, Republic of the': 'CG',
	'Congo (Democratic Republic)': 'CD',
	DRC: 'CD',
	DPRK: 'KP',
	'Czech Republic': 'CZ',
	'Hong Kong': 'HK',
	'China, Hong Kong Special Administrative Region': 'HK',
	Macau: 'MO',
	Macedonia: 'MK',
	'North Macedonia, The Republic of': 'MK',
	Myanmar: 'MM',
	Palestine: 'PS',
	'State of Palestine': 'PS',
	'Occupied Palestinian Territories': 'PS',
	'West Bank': 'PS',
	'Gaza Strip': 'PS',
	Gaza: 'PS',
	Turkey: 'TR',
	Phillipines: 'PH',
	'The Philippines': 'PH',
	'The Russian Federation': 'RU',
	'Republic of Serbia': 'RS',
};

export const SANCTIONS_LIST_DOWNLOAD = {
	PROTOCOL: 'https:',
	MAXIMUM_REDIRECTS: 5,
	LOCATION_HEADER: 'location',
	REDIRECT_STATUSES: new Set([301, 302, 303, 307, 308]) as ReadonlySet<number>,
	EU_TOKEN_PARAMETER: 'token',
} as const;

export const SANCTIONS_NAME_MATCH = {
	MAXIMUM_SCORE: 100,
	MINIMUM_SHARED_TOKENS: 2,
	NEAR_TOKEN_MINIMUM_LENGTH: 4,
	NEAR_TOKEN_MINIMUM_SCORE: 80,
	SCORE_ROUNDING: 0.5,
	CANDIDATE_BATCH_SIZE: 500,
	SEARCH_TEXT_SEPARATOR: '\n',
	SEARCH_WILDCARD: '%',
	ADDRESS_CONTENT_SEPARATOR: ':',
} as const;

export const SANCTIONS_ADDRESS_MATCH_SCORE = SANCTIONS_NAME_MATCH.MAXIMUM_SCORE;

export const SANCTIONS_POSSIBLE_REVIEW_BUSINESS_DAYS = 1;

export const OFAC_REPORT_DUE_BUSINESS_DAYS = 10;

export const OFAC_REPORT_ALERT_LEAD_BUSINESS_DAYS = [5, 2] as const;

export const OFAC_REPORT_OVERDUE_ALERT = {
	STAGE: 'overdue',
} as const;

export const SANCTIONS_REGION_REPEAT = {
	THRESHOLD: 3,
	WINDOW_SECONDS: 30 * SECONDS_PER_DAY,
	SUBJECT_REFERENCE: 'request_ip',
	KEY_PREFIX: 'sanctions:region-refusals:',
} as const;

export const SanctionsCaseErrorCode = {
	NOT_FOUND: 'sanctions_case_not_found',
	TRANSITION_INVALID: 'sanctions_case_transition_invalid',
	CHANGED_SINCE_REVIEW: 'sanctions_case_changed_since_review',
	LICENCE_REQUIRED: 'sanctions_case_licence_required',
	BLOCKED_PROPERTY_SAFE_UNSET: 'blocked_property_safe_unset',
	NOTHING_TO_TRANSFER: 'sanctions_case_nothing_to_transfer',
	APPEAL_NOT_ALLOWED: 'sanctions_appeal_not_allowed',
	APPEAL_NOT_FOUND: 'sanctions_appeal_not_found',
	REPORT_NOT_FOUND: 'ofac_report_not_found',
	REPORT_ALREADY_FILED: 'ofac_report_already_filed',
	LIST_SOURCE_NOT_HELD: 'sanctions_list_source_not_held',
	RELEASE_NOT_ALLOWED: 'sanctions_release_not_allowed',
	RELEASE_WALLET_MISSING: 'sanctions_release_wallet_missing',
	NO_DENIED_DEPOSITS: 'sanctions_case_no_denied_deposits',
	ADMIN_SAFE_UNKNOWN: 'sanctions_admin_safe_unknown',
	MEMBER_ACCESS_SUSPENDED: 'sanctions_member_access_suspended',
} as const;

export const SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE = `Your access is paused while Snapflow reviews your account for a possible sanctions list match. Your own organization shows the review and how to appeal. You can still sign out, export your data and delete your account. Contact ${SUPPORT_EMAIL} if you need help.`;

export const SANCTIONS_CASE_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
	searchMatchLimit: 500,
} as const;

export const SANCTIONS_NOTICE_REASON = {
	SERVICE_REFUSED: 'Snapflow is required by law to stop service',
	HOST_EARNINGS_BLOCKED:
		'Snapflow is required by law to hold them while a legal review is open',
} as const;

export const SANCTIONS_NOTICE_KEY = {
	SERVICE_REFUSED: 'sanctions.service-refused',
	REVIEW_PENDING: 'sanctions.review-pending',
	CLEARED: 'sanctions.cleared',
	HOST_EARNINGS_BLOCKED: 'sanctions.host-earnings-blocked',
} as const;

export const OFAC_LEGAL_AUTHORITY = {
	BLOCKED_INITIAL: '31 CFR 501.603(b)(1)',
	BLOCKED_ANNUAL: '31 CFR 501.603(b)(2)',
	UNBLOCKING: '31 CFR 501.603(b)(3)',
	REJECTED: '31 CFR 501.604',
	RECORDS: '31 CFR 501.601',
} as const;

export const SANCTIONS_REJECTION_REPEAT_SECONDS = SECONDS_PER_DAY;

export const OFAC_ANNUAL_REPORT = {
	AS_OF_MONTH_INDEX: 5,
	AS_OF_DAY: 30,
	DUE_MONTH_INDEX: 8,
	DUE_DAY: 30,
} as const;

export const SANCTIONS_REPORTING_JOB = {
	DEADLINES: 'check-sanctions-deadlines',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;

export const SANCTIONS_SAFE_BATCH = {
	TRANSFER_NAME: 'Snapflow blocked property transfer',
	RELEASE_NAME: 'Snapflow blocked property release',
	DEPOSIT_RELEASE_NAME: 'Snapflow deposit release',
} as const;

export const SANCTIONS_PROPERTY_DESCRIPTION = {
	BLOCKED_EARNINGS: 'Host earnings held as blocked property',
	CUSTOMER_DATA:
		'Customer data (volumes, snapshots, images, registry, logs) kept without access',
	RELAY: 'Request to relay a team wallet transaction',
	PAYOUT_PIN: 'Request to pin a host payout address',
	WITHDRAWAL_RELAY: 'Request to relay a host earnings withdrawal',
	TOP_UP: 'Automatic USDC top-up of a team escrow account',
} as const;

export const SANCTIONS_RESCREEN = {
	BATCH_SIZE: 200,
	ALERT_SUBJECT_SAMPLE: 5,
} as const;
