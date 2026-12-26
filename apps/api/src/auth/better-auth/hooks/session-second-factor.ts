/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { hasVerifiedSecondFactor } from '../../utils/second-factor.util';
import { PASSKEY_MODEL } from '../account/passkey-removal';
import type { AuthMiddlewareContext, AuthSession } from './request-session';

export function hasSessionSecondFactor(
	context: AuthMiddlewareContext,
	session: AuthSession
): Promise<boolean> {
	return hasVerifiedSecondFactor({
		session: session.session,
		twoFactorEnabled: Reflect.get(session.user, 'twoFactorEnabled'),
		countPasskeys: () =>
			context.context.adapter.count({
				model: PASSKEY_MODEL,
				where: [{ field: 'userId', value: session.user.id }],
			}),
	});
}
