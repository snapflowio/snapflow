/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DAYS_PER_WEEK,
	SECONDS_PER_DAY,
} from '@snapflow/schemas/common/constants/time.constants';

export const DEFAULT_SANCTIONED_COUNTRIES = [
	'CU',
	'IR',
	'KP',
	'SY',
	'RU',
	'BY',
];

export const DEFAULT_SANCTIONED_SUBDIVISIONS = [
	'UA-43',
	'UA-40',
	'UA-14',
	'UA-09',
	'UA-23',
	'UA-65',
];

export const DEFAULT_GPU_RESTRICTED_CUSTOMER_COUNTRIES = ['CN', 'HK', 'MO'];

export const DEFAULT_SANCTIONS_LIST_URL = {
	OFAC_SDN:
		'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.XML',
	OFAC_CONSOLIDATED:
		'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/CONSOLIDATED.XML',
	EU: 'https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content',
	UK: 'https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.xml',
	UN: 'https://scsanctions.un.org/resources/xml/en/consolidated.xml',
} as const;

export const DEFAULT_SANCTIONS_NAME_SCORE = {
	REVIEW: 85,
	STRONG: 95,
} as const;

export const DEFAULT_SANCTIONS_FULL_RESCREEN_INTERVAL_SECONDS =
	DAYS_PER_WEEK * SECONDS_PER_DAY;

export const DEFAULT_SANCTIONS_REVIEW_HOURS = 24;

export const DEFAULT_SANCTIONS_APPEAL_RETENTION_DAYS = 365;

export const MINIMUM_SANCTIONS_RECORD_RETENTION_DAYS = 3653;

export const DEFAULT_SANCTIONS_RECORD_RETENTION_DAYS =
	MINIMUM_SANCTIONS_RECORD_RETENTION_DAYS;
