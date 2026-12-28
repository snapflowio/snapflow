/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Account } from 'better-auth';

const DISCARDED_OAUTH_TOKENS = {
	accessToken: null,
	refreshToken: null,
	idToken: null,
	accessTokenExpiresAt: null,
	refreshTokenExpiresAt: null,
} as const satisfies Partial<Account>;

export function withoutOAuthTokens<Data extends Partial<Account>>(
	account: Data
): Data & typeof DISCARDED_OAUTH_TOKENS {
	return { ...account, ...DISCARDED_OAUTH_TOKENS };
}
