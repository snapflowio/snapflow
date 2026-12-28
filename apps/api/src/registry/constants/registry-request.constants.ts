/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
} from '@snapflow/schemas/common/constants/time.constants';

export const MAXIMUM_DOCUMENT_MEBIBYTES = 4;

export const REGISTRY_REQUEST = {
	TIMEOUT_MILLISECONDS: 15 * MILLISECONDS_PER_SECOND,
	MAX_RESPONSE_BYTES: 64 * 1_024,
	MAXIMUM_DOCUMENT_BYTES: MAXIMUM_DOCUMENT_MEBIBYTES * 1_024 * 1_024,
} as const;

export const REGISTRY_TAG_PAGE = {
	SIZE: 500,
	LINK_HEADER: 'link',
	NEXT_LINK_PATTERN: /\brel="?next"?/,
} as const;

export const REGISTRY_IMAGE_CACHE = {
	KEY_PREFIX: 'registry:public-image-configuration',
	TTL_SECONDS: SECONDS_PER_DAY,
	MAXIMUM_LENGTH: 64 * 1_024,
} as const;
