/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { SortDirection } from '@snapflow/schemas/common/enums/sort-direction.enum';
import {
	ArrayMaxSize,
	ArrayMinSize,
	ArrayUnique,
	IsArray,
	IsBoolean,
	IsEnum,
	IsUUID,
} from 'class-validator';
import { EnumArrayQuery } from '../../common/decorators/enum-array-query.decorator';
import { SearchQuery } from '../../common/decorators/search-query.decorator';
import {
	SortDirectionQuery,
	SortFieldQuery,
} from '../../common/decorators/sort-query.decorator';
import {
	CursorPageDto,
	CursorPageQueryDto,
} from '../../common/dto/cursor-page.dto';
import { SignupMode } from '../../settings/constants/settings.constants';
import { USER_ACCESS_DECISION_MAXIMUM } from '../constants/user-access.constants';
import type { User } from '../entities/user.entity';
import { AdminUserSortField } from '../enums/admin-user-sort-field.enum';
import { AdminUserStatus } from '../enums/admin-user-status.enum';
import { SystemRole } from '../enums/system-role.enum';
import {
	UserAccessDecision,
	UserAccessStatus,
} from '../enums/user-access-status.enum';

const DEFAULT_SORT_FIELD = AdminUserSortField.CREATED_AT;
const DEFAULT_SORT_DIRECTION = SortDirection.DESC;

@ApiSchema({ name: 'AdminUserListQuery' })
export class AdminUserListQueryDto extends CursorPageQueryDto {
	@SearchQuery('Name or email fragment')
	query?: string;

	@EnumArrayQuery({
		enum: SystemRole,
		enumName: 'SystemRole',
		description: 'Roles to include',
	})
	roles?: SystemRole[];

	@EnumArrayQuery({
		enum: AdminUserStatus,
		enumName: 'AdminUserStatus',
		description: 'Account statuses to include',
	})
	statuses?: AdminUserStatus[];

	@EnumArrayQuery({
		enum: UserAccessStatus,
		enumName: 'UserAccessStatus',
		description: 'Waitlist access statuses to include',
	})
	accessStatuses?: UserAccessStatus[];

	@SortFieldQuery({
		enum: AdminUserSortField,
		enumName: 'AdminUserSortField',
		default: DEFAULT_SORT_FIELD,
	})
	sort = DEFAULT_SORT_FIELD;

	@SortDirectionQuery(DEFAULT_SORT_DIRECTION)
	order = DEFAULT_SORT_DIRECTION;
}

@ApiSchema({ name: 'AdminUser' })
export class AdminUserDto {
	@ApiProperty({ format: 'uuid' })
	id: string;

	@ApiProperty()
	name: string;

	@ApiProperty()
	email: string;

	@ApiProperty({ enum: SystemRole, enumName: 'SystemRole' })
	role: SystemRole;

	@ApiProperty()
	emailVerified: boolean;

	@ApiProperty({ description: 'Verified TOTP two-factor authentication' })
	twoFactorEnabled: boolean;

	@ApiProperty({ description: 'At least one registered passkey' })
	passkeyRegistered: boolean;

	@ApiProperty({
		description:
			'Can read restricted abuse evidence, such as material from CSAM reports',
	})
	restrictedEvidenceAccess: boolean;

	@ApiProperty({
		enum: UserAccessStatus,
		enumName: 'UserAccessStatus',
		description:
			'Pending accounts are on the waitlist and cannot sign in until approved',
	})
	accessStatus: UserAccessStatus;

	@ApiProperty({
		type: String,
		format: 'date-time',
		nullable: true,
		description: 'When an administrator last approved or rejected the account',
	})
	accessDecidedAt: string | null;

	@ApiProperty()
	banned: boolean;

	@ApiProperty({ type: String, nullable: true })
	banReason: string | null;

	@ApiProperty({ type: String, format: 'date-time', nullable: true })
	banExpires: string | null;

	@ApiProperty({ format: 'date-time' })
	createdAt: string;

	static from(user: User, passkeyRegistered: boolean): AdminUserDto {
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
			accessDecidedAt: user.accessDecidedAt?.toISOString() ?? null,
			banned: user.banned,
			banReason: user.banReason,
			banExpires: user.banExpires?.toISOString() ?? null,
			createdAt: user.createdAt.toISOString(),
		};
	}
}

@ApiSchema({ name: 'AdminUserPage' })
export class AdminUserPageDto extends CursorPageDto<AdminUserDto> {
	@ApiProperty({ type: AdminUserDto, isArray: true })
	declare items: AdminUserDto[];
}

@ApiSchema({ name: 'SetUserAccess' })
export class SetUserAccessDto {
	@ApiProperty({
		type: [String],
		format: 'uuid',
		minItems: 1,
		maxItems: USER_ACCESS_DECISION_MAXIMUM,
		description: 'Users to approve or reject',
	})
	@IsArray()
	@ArrayMinSize(1)
	@ArrayMaxSize(USER_ACCESS_DECISION_MAXIMUM)
	@ArrayUnique()
	@IsUUID('all', { each: true })
	userIds: string[];

	@ApiProperty({
		enum: UserAccessDecision,
		enumName: 'UserAccessDecision',
		description:
			'Approved lets the users sign in and emails them; rejected keeps pending users out without an email. Approved accounts cannot be rejected; ban them instead.',
	})
	@IsEnum(UserAccessDecision)
	status: UserAccessDecision;
}

@ApiSchema({ name: 'UserAccessResult' })
export class UserAccessResultDto {
	@ApiProperty({ type: AdminUserDto, isArray: true })
	users: AdminUserDto[];

	@ApiProperty({
		description: 'Users whose access changed; the others already had it',
	})
	changed: number;
}

@ApiSchema({ name: 'Waitlist' })
export class WaitlistDto {
	@ApiProperty({ enum: SignupMode, enumName: 'SignupMode' })
	signupMode: SignupMode;

	@ApiProperty({ description: 'Accounts waiting for approval' })
	pending: number;
}

@ApiSchema({ name: 'SetRestrictedEvidenceAccess' })
export class SetRestrictedEvidenceAccessDto {
	@ApiProperty({
		description:
			'Whether the admin can read restricted abuse evidence; only admins who already hold it can change it',
	})
	@IsBoolean()
	granted: boolean;
}
