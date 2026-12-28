/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';
import {
	createdAtColumn,
	nullableColumn,
	timestampColumn,
	updatedAtColumn,
	uuidColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { HostVerificationKind } from '../enums/host-verification-kind.enum';
import { HostVerificationStatus } from '../enums/host-verification-status.enum';

@Entity({ tableName: 'host_profile' })
@Index({
	name: 'IDX_host_profile_verification_queue',
	properties: ['verificationStatus', 'verificationRequestedAt'],
})
@Check({
	name: 'CHK_host_profile_verification_status',
	expression: `"verificationStatus" in (${sqlValueList(HostVerificationStatus)})`,
})
@Check({
	name: 'CHK_host_profile_verification_kind',
	expression: `"verificationKind" is null or "verificationKind" in (${sqlValueList(HostVerificationKind)})`,
})
@Check({
	name: 'CHK_host_profile_verified',
	expression: `("verificationStatus" = '${HostVerificationStatus.VERIFIED}') = ("verifiedAt" is not null and "verificationExpiresAt" is not null and "verificationKind" is not null)`,
})
export class HostProfile {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'displayName'
		| 'description'
		| 'verificationStatus'
		| 'verificationKind'
		| 'verificationRequestedAt'
		| 'verifiedAt'
		| 'verifiedBy'
		| 'verificationExpiresAt'
		| 'verificationNote';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_profile_organization',
	})
	organizationId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${HOST_PROFILE_LIMITS.DISPLAY_NAME_MAX_LENGTH})`,
		fieldName: 'displayName',
		nullable: true,
	})
	displayName: string | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${HOST_PROFILE_LIMITS.DESCRIPTION_MAX_LENGTH})`,
		fieldName: 'description',
		nullable: true,
	})
	description: string | null = null;

	@Property({
		...varcharColumn('verificationStatus'),
		default: HostVerificationStatus.NONE,
	})
	verificationStatus: HostVerificationStatus = HostVerificationStatus.NONE;

	@Property(nullableColumn(varcharColumn('verificationKind')))
	verificationKind: HostVerificationKind | null = null;

	@Property(nullableColumn(timestampColumn('verificationRequestedAt')))
	verificationRequestedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('verifiedAt')))
	verifiedAt: Date | null = null;

	@Property(nullableColumn(uuidColumn('verifiedBy')))
	verifiedBy: string | null = null;

	@Property(nullableColumn(timestampColumn('verificationExpiresAt')))
	verificationExpiresAt: Date | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${HOST_PROFILE_LIMITS.VERIFICATION_NOTE_MAX_LENGTH})`,
		fieldName: 'verificationNote',
		nullable: true,
	})
	verificationNote: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
