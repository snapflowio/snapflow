/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

export const API_KEY_PREFIX = 'snapflow_';
export const API_KEY_HEADER = 'x-api-key';
export const API_KEY_VISIBLE_SECRET_CHARACTERS = 6;
export const API_KEY_VISIBLE_CHARACTERS =
	API_KEY_PREFIX.length + API_KEY_VISIBLE_SECRET_CHARACTERS;
export const API_KEY_MIN_EXPIRATION_DAYS = 1;
export const API_KEY_MAX_EXPIRATION_DAYS = 365;
export const ORGANIZATION_API_KEY_LIMIT = 500;

export const API_KEY_LAST_REQUEST_RESOLUTION_MILLISECONDS =
	MILLISECONDS_PER_MINUTE;

export const API_KEY_CONFIG_ID = {
	DEFAULT: 'default',
	MACHINE_ENROLLMENT: 'machine-enrollment',
} as const;

export type ApiKeyConfigId =
	(typeof API_KEY_CONFIG_ID)[keyof typeof API_KEY_CONFIG_ID];
