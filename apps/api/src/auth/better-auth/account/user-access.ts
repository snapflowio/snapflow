/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APIError } from 'better-auth/api';
import { UserAccessStatus } from '../../../user/enums/user-access-status.enum';
import type { UserAccessService } from '../../../user/services/user-access.service';
import { AUTH_ERROR } from '../../constants/auth-errors.constants';
import { AUTH_PATH } from '../../constants/auth-paths.constants';

export interface UserAccessDependencies {
	userAccess: Pick<
		UserAccessService,
		'signupStatus' | 'sessionStatus' | 'notifyWaitlisted'
	>;
}

export async function signupAccessStatus(
	{ userAccess }: UserAccessDependencies,
	email: string,
	selfService: boolean
): Promise<UserAccessStatus> {
	if (!selfService) return UserAccessStatus.APPROVED;
	const status = await userAccess.signupStatus(email);
	if (status === null) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.SIGNUP_CLOSED);
	}
	return status;
}

export async function assertSessionAccess(
	{ userAccess }: UserAccessDependencies,
	userId: string,
	path: string | undefined
): Promise<void> {
	if (path === AUTH_PATH.ADMIN_IMPERSONATE_USER) return;
	const status = await userAccess.sessionStatus(userId);
	if (status === UserAccessStatus.PENDING) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.ACCOUNT_PENDING_APPROVAL);
	}
	if (status === UserAccessStatus.REJECTED) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.ACCOUNT_NOT_APPROVED);
	}
}
