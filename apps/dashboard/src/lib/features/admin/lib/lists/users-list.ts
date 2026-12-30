/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminUser,
	AdminUserSortField,
	AdminUserStatus,
	SystemRole,
	UserAccessStatus,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';

export const USER_SORT_OPTIONS = [
	{ id: 'name', label: 'Name' },
	{ id: 'created', label: 'Joined' },
] as const;

export const USER_SORT_FIELDS = {
	name: AdminUserSortField.Name,
	created: AdminUserSortField.CreatedAt,
} as const satisfies Record<
	SortColumn<typeof USER_SORT_OPTIONS>,
	AdminUserSortField
>;

export const USER_ROLE_LABELS = {
	[SystemRole.Admin]: 'Admin',
	[SystemRole.User]: 'User',
} as const satisfies Record<SystemRole, string>;

export const USER_STATUS_LABELS = {
	[AdminUserStatus.Active]: 'Active',
	[AdminUserStatus.Banned]: 'Banned',
} as const satisfies Record<AdminUserStatus, string>;

export const USER_ACCESS_LABELS = {
	[UserAccessStatus.Pending]: 'Waitlisted',
	[UserAccessStatus.Approved]: 'Approved',
	[UserAccessStatus.Rejected]: 'Rejected',
} as const satisfies Record<UserAccessStatus, string>;

export const USER_FILTER_KEYS = ['role', 'status', 'access'] as const;

export const USER_PANEL_PARAM = 'user';

export const usersSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['name', 'created']),
	role: searchParamArray(z.enum(SystemRole)).catch([]),
	status: searchParamArray(z.enum(AdminUserStatus)).catch([]),
	access: searchParamArray(z.enum(UserAccessStatus)).catch([]),
	user: z.string().optional().catch(undefined),
});

export const ONLINE_LABEL = 'Online';

export const OFFLINE_LABEL = 'Offline';

export const NEVER_LOGGED_IN_LABEL = 'Never';

export const CONTRACT_ENDED_LABEL = 'Contract ended';

export function contractEnded(
	user: Pick<AdminUser, 'contractEndedAt'>
): boolean {
	return user.contractEndedAt !== null;
}

interface UserStatusBadge {
	label: string;
	variant: BadgeVariant;
}

export function userStatusBadge(user: AdminUser): UserStatusBadge {
	if (user.banned) return { label: 'Banned', variant: 'error' };
	if (contractEnded(user)) {
		return { label: CONTRACT_ENDED_LABEL, variant: 'warning' };
	}
	if (user.accessStatus === UserAccessStatus.Pending) {
		return { label: USER_ACCESS_LABELS.pending, variant: 'warning' };
	}
	if (user.accessStatus === UserAccessStatus.Rejected) {
		return { label: USER_ACCESS_LABELS.rejected, variant: 'neutral' };
	}
	return { label: 'Active', variant: 'success' };
}
