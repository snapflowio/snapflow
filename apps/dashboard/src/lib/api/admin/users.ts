/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminListUsersData,
	type AdminUser,
	AdminUserSortField,
	adminListUsers,
	adminReinstateAccountContract,
	adminSetRestrictedEvidenceAccess,
	adminSetUserAccess,
	type SetRestrictedEvidenceAccess,
	SortDirection,
	UserAccessDecision,
	type UserAccessResult,
	UserAccessStatus,
} from '@snapflow/api-client';
import {
	adminGetUserOptions,
	adminGetUserQueryKey,
	adminGetWaitlistOptions,
	adminGetWaitlistQueryKey,
	adminListOnlineUsersOptions,
	adminListUsersInfiniteOptions,
	adminListUsersQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
	queryOptions,
} from '@tanstack/svelte-query';
import { authClient } from '#lib/api/auth/client.ts';
import { unwrapAuthResult } from '#lib/api/auth/result.ts';
import { AUTH_ROLE, type AuthRole } from '#lib/api/auth/role.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { pluralize } from '#lib/utils/text.ts';

const ONLINE_USERS_REFRESH_MILLISECONDS = 15_000;

export interface AdminUserBan {
	banExpiresIn?: number;
	banReason: string;
	user: AdminUser;
}

export interface AdminRoleChange {
	role: AuthRole;
	user: AdminUser;
}

export interface AdminUserAccessChange {
	users: readonly AdminUser[];
	status: UserAccessDecision;
}

const userListInvalidates = () => [adminListUsersQueryKey()];
const accessInvalidates = () => [
	adminListUsersQueryKey(),
	adminGetWaitlistQueryKey(),
];

export function adminWaitlistQueryOptions() {
	return adminGetWaitlistOptions();
}

export function adminOnlineUsersQueryOptions() {
	return queryOptions({
		...adminListOnlineUsersOptions(),
		refetchInterval: ONLINE_USERS_REFRESH_MILLISECONDS,
	});
}

const DECISION_VERB = {
	[UserAccessDecision.Approved]: 'approved',
	[UserAccessDecision.Rejected]: 'rejected',
} as const satisfies Record<UserAccessDecision, string>;

function accessChangeMessage(
	result: UserAccessResult,
	status: UserAccessDecision
): string {
	if (result.changed === 0) return 'Nobody was waiting';
	const people = pluralize(result.changed, 'person', 'people');
	return `${people} ${DECISION_VERB[status]}`;
}

export function setUserAccessMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ users, status }: AdminUserAccessChange) => {
			const { data } = await adminSetUserAccess({
				body: { userIds: users.map((user) => user.id), status },
			});
			return data;
		},
		onSuccess: async (_result, { users }, _mutateResult, context) => {
			await Promise.all(users.map((user) => invalidateUser(user, context)));
		},
		meta: {
			success: (result, { status }) => accessChangeMessage(result, status),
			failure: 'Failed to change waitlist access',
			invalidates: accessInvalidates(),
		},
	});
}

export function approveWaitlistMutationOptions() {
	return appMutationOptions({
		mutationFn: async (count: number): Promise<UserAccessResult> => {
			const { data: page } = await adminListUsers({
				query: {
					accessStatuses: [UserAccessStatus.Pending],
					sort: AdminUserSortField.CreatedAt,
					order: SortDirection.Asc,
					limit: count,
				},
			});
			if (page.items.length === 0) return { users: [], changed: 0 };
			const { data } = await adminSetUserAccess({
				body: {
					userIds: page.items.map((user) => user.id),
					status: UserAccessDecision.Approved,
				},
			});
			return data;
		},
		meta: {
			success: (result) =>
				accessChangeMessage(result, UserAccessDecision.Approved),
			failure: 'Failed to approve the waitlist',
			invalidates: accessInvalidates(),
		},
	});
}

export function adminUsersInfiniteQueryOptions(
	query: AdminListUsersData['query']
) {
	return adminListUsersInfiniteOptions({ query });
}

export function adminUserQueryOptions(userId: string) {
	return adminGetUserOptions({ path: { userId } });
}

function invalidateUser(
	user: AdminUser,
	context: MutationFunctionContext
): Promise<void> {
	return context.client.invalidateQueries({
		queryKey: adminGetUserQueryKey({ path: { userId: user.id } }),
	});
}

export function setUserRoleMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ role, user }: AdminRoleChange) => {
			unwrapAuthResult(
				await authClient.admin.setRole({ userId: user.id, role })
			);
			return role;
		},
		onSuccess: (_role, { user }, _result, context) =>
			invalidateUser(user, context),
		meta: {
			success: (role) =>
				role === AUTH_ROLE.ADMIN
					? 'Administrator added'
					: 'Administrator removed',
			failure: 'Failed to change the user role',
			invalidates: userListInvalidates(),
		},
	});
}

export function banUserMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ banExpiresIn, banReason, user }: AdminUserBan) =>
			unwrapAuthResult(
				await authClient.admin.banUser({
					userId: user.id,
					banReason,
					banExpiresIn,
				})
			),
		onSuccess: (_result, { user }, _mutateResult, context) =>
			invalidateUser(user, context),
		meta: {
			success: 'User banned',
			failure: 'Failed to ban user',
			invalidates: userListInvalidates(),
		},
	});
}

export function unbanUserMutationOptions() {
	return mutationOptions({
		mutationFn: async (user: AdminUser) =>
			unwrapAuthResult(await authClient.admin.unbanUser({ userId: user.id })),
		onSuccess: (_result, user, _mutateResult, context) =>
			invalidateUser(user, context),
		meta: {
			success: 'User unbanned',
			failure: 'Failed to unban user',
			invalidates: userListInvalidates(),
		},
	});
}

export function revokeUserSessionsMutationOptions() {
	return mutationOptions({
		mutationFn: async (user: AdminUser) =>
			unwrapAuthResult(
				await authClient.admin.revokeUserSessions({ userId: user.id })
			),
		meta: {
			success: 'User signed out everywhere',
			failure: 'Failed to revoke user sessions',
			invalidates: userListInvalidates(),
		},
	});
}

export function removeUserMutationOptions() {
	return mutationOptions({
		mutationFn: async (user: AdminUser) =>
			unwrapAuthResult(await authClient.admin.removeUser({ userId: user.id })),
		meta: {
			success: 'User deleted',
			failure: 'Failed to delete user',
			invalidates: accessInvalidates(),
		},
	});
}

export function stopImpersonatingMutationOptions() {
	return mutationOptions({
		mutationFn: async () =>
			unwrapAuthResult(await authClient.admin.stopImpersonating()),
		meta: { failure: 'Failed to stop impersonating' },
	});
}

export function impersonateUserMutationOptions() {
	return mutationOptions({
		mutationFn: async (user: AdminUser) =>
			unwrapAuthResult(
				await authClient.admin.impersonateUser({ userId: user.id })
			),
		meta: { failure: 'Failed to impersonate user' },
	});
}

export function setRestrictedEvidenceAccessMutationOptions() {
	return mutationOptions({
		mutationFn: ({
			user,
			granted,
		}: SetRestrictedEvidenceAccess & { user: AdminUser }) =>
			adminSetRestrictedEvidenceAccess({
				path: { userId: user.id },
				body: { granted },
			}),
		onSuccess: (_result, { user }, _mutateResult, context) =>
			invalidateUser(user, context),
		meta: {
			success: 'Restricted evidence access updated',
			failure: 'Failed to change restricted evidence access',
			invalidates: userListInvalidates(),
		},
	});
}

export function reinstateAccountContractMutationOptions() {
	return mutationOptions({
		mutationFn: async (user: AdminUser) => {
			await adminReinstateAccountContract({ path: { userId: user.id } });
		},
		onSuccess: (_result, user, _mutateResult, context) =>
			invalidateUser(user, context),
		meta: {
			success: 'Contract reinstated',
			failure: 'Failed to reinstate the contract',
			invalidates: userListInvalidates(),
		},
	});
}
