/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const ENV_RESOLUTION_LIMITS = {
	MAXIMUM_VALUE_LENGTH: 131_072,
	MAXIMUM_TOTAL_LENGTH: 1_048_576,
	MAXIMUM_DEPTH: 64,
} as const;

export const ENV_LIMIT_ISSUES = {
	tooDeep: (name: string) =>
		`The environment variable ${name} refers to more than ${ENV_RESOLUTION_LIMITS.MAXIMUM_DEPTH} nested variables`,
	tooLong: `An environment variable is longer than ${ENV_RESOLUTION_LIMITS.MAXIMUM_VALUE_LENGTH} characters after its references are replaced`,
	tooLongTogether: `The environment variables are longer than ${ENV_RESOLUTION_LIMITS.MAXIMUM_TOTAL_LENGTH} characters together after their references are replaced`,
} as const;
