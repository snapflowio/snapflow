/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SortDirection,
	sortDirectionSchema,
} from '@snapflow/schemas/common/enums/sort-direction.enum';
import {
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { USER_ACCESS_DECISION_MAXIMUM } from '@snapflow/schemas/user/constants/user-access.constants';
import * as z from 'zod';
import type { AccountClosure } from '../../account-closure/entities/account-closure.entity';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { signupModeSchema } from '../../settings/enums/signup-mode.enum';
import type { User } from '../entities/user.entity';
import {
	AdminUserSortField,
	adminUserSortFieldSchema,
} from '../enums/admin-user-sort-field.enum';
import { adminUserStatusSchema } from '../enums/admin-user-status.enum';
import { systemRoleSchema } from '../enums/system-role.enum';
import {
	userAccessDecisionSchema,
	userAccessStatusSchema,
} from '../enums/user-access-status.enum';

export const adminUserListQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	query: searchQuery('Name or email fragment'),
	roles: queryArray(systemRoleSchema).meta({ description: 'Roles to include' }),
	statuses: queryArray(adminUserStatusSchema).meta({
		description: 'Account statuses to include',
	}),
	accessStatuses: queryArray(userAccessStatusSchema).meta({
		description: 'Waitlist access statuses to include',
	}),
	sort: adminUserSortFieldSchema
		.default(AdminUserSortField.CREATED_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type AdminUserListQueryDto = z.output<typeof adminUserListQuerySchema>;

export const adminUserSchema = contract(
	'AdminUser',
	z.object({
		id: z.uuid(),
		name: z.string(),
		email: z.string(),
		role: systemRoleSchema,
		emailVerified: z.boolean(),
		twoFactorEnabled: z
			.boolean()
			.meta({ description: 'Verified TOTP two-factor authentication' }),
		passkeyRegistered: z
			.boolean()
			.meta({ description: 'At least one registered passkey' }),
		restrictedEvidenceAccess: z.boolean().meta({
			description:
				'Can read restricted abuse evidence, such as material from CSAM reports',
		}),
		accessStatus: userAccessStatusSchema.meta({
			description:
				'Pending accounts are on the waitlist and cannot sign in until approved',
		}),
		accessDecidedAt: nullableTimestamp.meta({
			description:
				'When an administrator last approved or rejected the account',
		}),
		banned: z.boolean(),
		banReason: z.string().nullable(),
		banExpires: nullableTimestamp,
		contractEndedAt: nullableTimestamp.meta({
			description:
				'When the account ended its contract; null while the contract runs or after an administrator reinstated it',
		}),
		contractExportUntil: nullableTimestamp.meta({
			description:
				'End of the export period of an ended contract; the account is deleted after it',
		}),
		lastLoginAt: nullableTimestamp.meta({
			description:
				'When the user last logged in, not counting impersonation; null when no login is recorded',
		}),
		createdAt: z.iso.datetime(),
	})
);

export type AdminUserDto = z.input<typeof adminUserSchema>;

export interface AdminUserFacts {
	passkeyRegistered: boolean;
	contractEnd: Pick<AccountClosure, 'contractEndedAt' | 'exportUntil'> | null;
}

export function toAdminUserDto(
	user: User,
	{ passkeyRegistered, contractEnd }: AdminUserFacts
): AdminUserDto {
	return {
		id: user.id,
		name: user.name,
		email: user.email,
		role: user.role,
		emailVerified: user.emailVerified,
		twoFactorEnabled: user.twoFactorEnabled,
		passkeyRegistered,
		restrictedEvidenceAccess: user.restrictedEvidenceAccess,
		accessStatus: user.accessStatus,
		accessDecidedAt: toIsoStringOrNull(user.accessDecidedAt),
		banned: user.banned,
		banReason: user.banReason,
		banExpires: toIsoStringOrNull(user.banExpires),
		contractEndedAt: toIsoStringOrNull(contractEnd?.contractEndedAt),
		contractExportUntil: toIsoStringOrNull(contractEnd?.exportUntil),
		lastLoginAt: toIsoStringOrNull(user.lastLoginAt),
		createdAt: user.createdAt.toISOString(),
	};
}

export const adminUserPageSchema = cursorPage('AdminUserPage', adminUserSchema);

export type AdminUserPageDto = z.input<typeof adminUserPageSchema>;

export const setUserAccessSchema = contract(
	'SetUserAccess',
	z.strictObject({
		userIds: z
			.array(z.uuid())
			.nonempty()
			.max(USER_ACCESS_DECISION_MAXIMUM)
			.check(uniqueItems)
			.meta({ description: 'Users to approve or reject' }),
		status: userAccessDecisionSchema.meta({
			description:
				'Approved lets the users sign in and emails them; rejected keeps pending users out without an email. Approved accounts cannot be rejected; ban them instead.',
		}),
	})
);

export type SetUserAccessDto = z.output<typeof setUserAccessSchema>;

export const userAccessResultSchema = contract(
	'UserAccessResult',
	z.object({
		users: z.array(adminUserSchema),
		changed: z.int().meta({
			description: 'Users whose access changed; the others already had it',
		}),
	})
);

export type UserAccessResultDto = z.input<typeof userAccessResultSchema>;

export const waitlistSchema = contract(
	'Waitlist',
	z.object({
		signupMode: signupModeSchema,
		pending: z.int().meta({ description: 'Accounts waiting for approval' }),
	})
);

export type WaitlistDto = z.input<typeof waitlistSchema>;

export const setRestrictedEvidenceAccessSchema = contract(
	'SetRestrictedEvidenceAccess',
	z.strictObject({
		granted: z.boolean().meta({
			description:
				'Whether the admin can read restricted abuse evidence; only admins who already hold it can change it',
		}),
	})
);

export type SetRestrictedEvidenceAccessDto = z.output<
	typeof setRestrictedEvidenceAccessSchema
>;
