/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getCurrentAdapter } from '@better-auth/core/context';
import type { GenericEndpointContext } from 'better-auth';
import { APIError } from 'better-auth/api';
import { UserAccessStatus } from '../../../user/enums/user-access-status.enum';
import type {
	StoredUserAccess,
	UserAccessService,
	UserAccessStore,
} from '../../../user/services/user-access.service';
import { AUTH_ERROR } from '../../constants/auth-errors.constants';
import { AUTH_PATH } from '../../constants/auth-paths.constants';
import type { AuthMiddlewareContext } from '../hooks/request-session';
import {
	ACCESS_DECIDED_AT_FIELD,
	ACCESS_STATUS_FIELD,
} from '../schema/additional-fields';

const USER_MODEL = 'user';

export interface UserAccessDependencies {
	userAccess: Pick<
		UserAccessService,
		'signupStatus' | 'sessionStatus' | 'notifyWaitlisted' | 'admitsPending'
	>;
}

const ONE_TIME_CODE_REQUESTED = { success: true } as const;

export async function answerUnadmittedCodeRequest(
	{ userAccess }: UserAccessDependencies,
	context: AuthMiddlewareContext
) {
	const email: unknown = context.body?.email;
	if (typeof email !== 'string') return;
	const found = await context.context.internalAdapter.findUserByEmail(email);
	if (!found) {
		return (await userAccess.signupStatus(email)) === null
			? context.json(ONE_TIME_CODE_REQUESTED)
			: undefined;
	}
	const status: unknown = Reflect.get(found.user, ACCESS_STATUS_FIELD);
	if (status === UserAccessStatus.REJECTED) {
		return context.json(ONE_TIME_CODE_REQUESTED);
	}
	if (
		status !== UserAccessStatus.PENDING ||
		(await userAccess.admitsPending(found.user.email))
	) {
		return;
	}
	await userAccess.notifyWaitlisted({ id: found.user.id });
	return context.json(ONE_TIME_CODE_REQUESTED);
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
	context: GenericEndpointContext | null | undefined
): Promise<void> {
	if (context?.path === AUTH_PATH.ADMIN_IMPERSONATE_USER) return;
	const status = await userAccess.sessionStatus(
		userId,
		context ? await authUserAccessStore(context) : undefined
	);
	if (status === UserAccessStatus.PENDING) {
		await userAccess.notifyWaitlisted({ id: userId });
		throw APIError.from('FORBIDDEN', AUTH_ERROR.ACCOUNT_PENDING_APPROVAL);
	}
	if (status === UserAccessStatus.REJECTED) {
		throw APIError.from('FORBIDDEN', AUTH_ERROR.ACCOUNT_NOT_APPROVED);
	}
}

async function authUserAccessStore(
	context: GenericEndpointContext
): Promise<UserAccessStore> {
	const adapter = await getCurrentAdapter(context.context.adapter);
	return {
		find: (userId) =>
			adapter.findOne<StoredUserAccess>({
				model: USER_MODEL,
				where: [{ field: 'id', value: userId }],
				select: ['email', ACCESS_STATUS_FIELD],
			}),
		admit: async (userId) =>
			(await adapter.updateMany({
				model: USER_MODEL,
				where: [
					{ field: 'id', value: userId },
					{ field: ACCESS_STATUS_FIELD, value: UserAccessStatus.PENDING },
				],
				update: {
					[ACCESS_STATUS_FIELD]: UserAccessStatus.APPROVED,
					[ACCESS_DECIDED_AT_FIELD]: new Date(),
				},
			})) > 0,
	};
}
