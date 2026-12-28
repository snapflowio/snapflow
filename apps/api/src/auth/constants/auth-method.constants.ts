/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const AuthMethod = {
	API_KEY: 'api-key',
	SESSION: 'session',
} as const;

export type AuthMethod = (typeof AuthMethod)[keyof typeof AuthMethod];

export const ALL_AUTH_METHODS: readonly AuthMethod[] =
	Object.values(AuthMethod);

export const AUTH_METHOD_SECURITY_SCHEME = {
	[AuthMethod.API_KEY]: 'bearer',
	[AuthMethod.SESSION]: 'session',
} as const satisfies Record<AuthMethod, string>;
