/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Entity,
	Enum,
	Index,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { OnboardingGoal, OnboardingStep } from '../enums/onboarding.enum';
import { SystemRole } from '../enums/system-role.enum';
import { UserAccessStatus } from '../enums/user-access-status.enum';

@Entity({ tableName: 'user' })
@Unique({ name: 'user_email_unique', properties: ['email'] })
@Index({ name: 'IDX_user_created', properties: ['createdAt', 'id'] })
@Index({ name: 'IDX_user_name', properties: ['name', 'id'] })
@Index({
	name: 'IDX_user_access_created',
	properties: ['accessStatus', 'createdAt', 'id'],
})
export class User {
	@PrimaryKey({ type: 'uuid', columnType: 'uuid' })
	id: string;

	@Property({ type: 'string', columnType: 'varchar' })
	name: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		default: '',
	})
	email: string;

	@Property({
		type: 'boolean',
		fieldName: 'emailVerified',
		default: false,
	})
	emailVerified: boolean;

	@Property({
		type: 'boolean',
		fieldName: 'twoFactorEnabled',
		default: false,
	})
	twoFactorEnabled: boolean;

	@Property({
		type: 'string',
		columnType: 'text',
		nullable: true,
	})
	image: string | null;

	@Enum({
		items: () => SystemRole,
		nativeEnumName: 'user_role_enum',
		default: SystemRole.USER,
	})
	role: SystemRole;

	@Enum({
		items: () => UserAccessStatus,
		nativeEnumName: 'user_access_status_enum',
		fieldName: 'accessStatus',
		default: UserAccessStatus.APPROVED,
	})
	accessStatus: UserAccessStatus = UserAccessStatus.APPROVED;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'accessDecidedAt',
		nullable: true,
	})
	accessDecidedAt: Date | null = null;

	@Property({
		type: 'boolean',
		fieldName: 'restrictedEvidenceAccess',
		default: false,
	})
	restrictedEvidenceAccess = false;

	@Property({
		type: 'boolean',
		default: false,
	})
	banned: boolean;

	@Property({
		type: 'string',
		columnType: 'text',
		fieldName: 'banReason',
		nullable: true,
	})
	banReason: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'banExpires',
		nullable: true,
	})
	banExpires: Date | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'bannedAt',
		nullable: true,
	})
	bannedAt: Date | null;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'lastActiveOrganizationId',
		nullable: true,
	})
	lastActiveOrganizationId: string | null;

	@Enum({
		items: () => OnboardingGoal,
		nativeEnumName: 'user_onboarding_goal_enum',
		fieldName: 'onboardingGoal',
		nullable: true,
	})
	onboardingGoal: OnboardingGoal | null = null;

	@Enum({
		items: () => OnboardingStep,
		nativeEnumName: 'user_onboarding_step_enum',
		fieldName: 'onboardingStep',
		nullable: true,
	})
	onboardingStep: OnboardingStep | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'onboardingCompletedAt',
		nullable: true,
	})
	onboardingCompletedAt: Date | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'lastLoginAt',
		nullable: true,
	})
	lastLoginAt: Date | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'updatedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
		onUpdate: () => new Date(),
	})
	updatedAt: Date;
}
