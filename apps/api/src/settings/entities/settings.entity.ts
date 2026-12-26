/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	booleanColumn,
	integerColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import type { QuotaTier } from '../../organization/types/quota-tier.types';
import {
	SETTINGS_ID,
	SETTINGS_POSITIVE_MINIMUM,
	SETTINGS_RESOURCE_VERSION_INITIAL,
} from '../constants/settings.constants';
import { AbuseEnforcementMode } from '../enums/abuse-enforcement-mode.enum';
import { DrainingMode } from '../enums/draining-mode.enum';
import { SignupMode } from '../enums/signup-mode.enum';

const NON_NEGATIVE_COLUMNS = [
	'maxCpuPerWorkload',
	'maxMemoryPerWorkload',
	'maxDiskPerWorkload',
	'listingMinimumDownlinkMbps',
	'listingMinimumUplinkMbps',
	'listingMinimumDiskRandomReadIops',
	'listingMinimumDiskSequentialMibps',
	'hostPayoutMinimumCents',
	'platformFeeBasisPoints',
	'gpuPlatformFeeBasisPoints',
	'minimumDepositCents',
	'storageMicroUsdPerGibMonth',
] as const;

const POSITIVE_COLUMNS = ['storageCapGibDefault'] as const;

@Entity({ tableName: 'settings' })
@Check({
	name: 'CHK_settings_singleton',
	expression: `"id" = ${SETTINGS_ID}`,
})
@Check({
	name: 'CHK_settings_non_negative',
	expression: NON_NEGATIVE_COLUMNS.map((column) => `"${column}" >= 0`).join(
		' and '
	),
})
@Check({
	name: 'CHK_settings_positive',
	expression: POSITIVE_COLUMNS.map(
		(column) => `"${column}" >= ${SETTINGS_POSITIVE_MINIMUM}`
	).join(' and '),
})
@Check({
	name: 'CHK_settings_abuse_enforcement_mode',
	expression: `"abuseEnforcementMode" in (${sqlValueList(AbuseEnforcementMode)})`,
})
@Check({
	name: 'CHK_settings_draining_mode',
	expression: `"drainingMode" in (${sqlValueList(DrainingMode)})`,
})
@Check({
	name: 'CHK_settings_signup_mode',
	expression: `"signupMode" in (${sqlValueList(SignupMode)})`,
})
@Check({
	name: 'CHK_settings_version',
	expression: '"resourceVersion" > 0',
})
export class Settings {
	@PrimaryKey({ type: 'integer', columnType: 'smallint', autoincrement: false })
	id: number = SETTINGS_ID;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'signupMode',
	})
	signupMode: SignupMode;

	@Property(integerColumn('maxCpuPerWorkload'))
	maxCpuPerWorkload: number;

	@Property(integerColumn('maxMemoryPerWorkload'))
	maxMemoryPerWorkload: number;

	@Property(integerColumn('maxDiskPerWorkload'))
	maxDiskPerWorkload: number;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'minimumMachineReleaseVersion',
		nullable: true,
	})
	minimumMachineReleaseVersion: string | null;

	@Property(integerColumn('listingMinimumDownlinkMbps'))
	listingMinimumDownlinkMbps: number;

	@Property(integerColumn('listingMinimumUplinkMbps'))
	listingMinimumUplinkMbps: number;

	@Property(integerColumn('listingMinimumDiskRandomReadIops'))
	listingMinimumDiskRandomReadIops: number;

	@Property(integerColumn('listingMinimumDiskSequentialMibps'))
	listingMinimumDiskSequentialMibps: number;

	@Property(integerColumn('hostPayoutMinimumCents'))
	hostPayoutMinimumCents: number;

	@Property(integerColumn('platformFeeBasisPoints'))
	platformFeeBasisPoints: number;

	@Property(integerColumn('gpuPlatformFeeBasisPoints'))
	gpuPlatformFeeBasisPoints: number;

	@Property(integerColumn('minimumDepositCents'))
	minimumDepositCents: number;

	@Property({ type: 'json', columnType: 'jsonb', fieldName: 'quotaTiers' })
	quotaTiers: QuotaTier[];

	@Property(integerColumn('storageMicroUsdPerGibMonth'))
	storageMicroUsdPerGibMonth: number;

	@Property(integerColumn('storageCapGibDefault'))
	storageCapGibDefault: number;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'abuseEnforcementMode',
	})
	abuseEnforcementMode: AbuseEnforcementMode;

	@Property(booleanColumn('maintenanceMode'))
	maintenanceMode: boolean;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'drainingMode',
	})
	drainingMode: DrainingMode;

	@Property(booleanColumn('drainingForce'))
	drainingForce: boolean;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'resourceVersion',
		version: true,
		default: SETTINGS_RESOURCE_VERSION_INITIAL,
	})
	resourceVersion = SETTINGS_RESOURCE_VERSION_INITIAL;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'updatedBy',
		nullable: true,
	})
	updatedBy: string | null = null;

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
