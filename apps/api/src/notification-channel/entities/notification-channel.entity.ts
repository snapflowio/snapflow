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
import { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import {
	DELIVERY_TARGET_CHECK,
	DeliveryTarget,
	type DeliveryTargetDefaults,
} from '../../delivery/entities/delivery-target.entity';
import {
	booleanColumn,
	createdAtColumn,
	textColumn,
	updatedAtColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';

const eventToggle = (fieldName: string) =>
	({ ...booleanColumn(fieldName), default: false }) as const;

@Entity({ tableName: 'notification_channel' })
@Index({
	name: 'IDX_notification_channel_organization_created',
	properties: ['organizationId', 'createdAt'],
})
@Check({
	name: 'CHK_notification_channel_type',
	expression: `"type" in (${sqlValueList(NotificationChannelType)})`,
})
@Check({
	name: 'CHK_notification_channel_disabled_reason',
	expression: DELIVERY_TARGET_CHECK.DISABLED_REASON,
})
@Check({
	name: 'CHK_notification_channel_enabled_state',
	expression: DELIVERY_TARGET_CHECK.ENABLED_STATE,
})
@Check({
	name: 'CHK_notification_channel_failure',
	expression: DELIVERY_TARGET_CHECK.FAILURE,
})
export class NotificationChannel extends DeliveryTarget {
	[OptionalProps]?:
		| DeliveryTargetDefaults
		| 'appDeploy'
		| 'appBuildError'
		| 'databaseBackup'
		| 'volumeBackup'
		| 'serverThreshold'
		| 'serviceCrashed'
		| 'serviceUnhealthy'
		| 'machineOffline'
		| 'scheduleFailed'
		| 'backupMissing'
		| 'billingLowBalance'
		| 'createdAt'
		| 'updatedAt';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_notification_channel_organization',
	})
	organizationId: string;

	@Property(textColumn('name'))
	name: string;

	@Property(varcharColumn('type'))
	type: NotificationChannelType;

	@Property(textColumn('encryptedConfig'))
	encryptedConfig: string;

	@Property(eventToggle('appDeploy'))
	appDeploy = false;

	@Property(eventToggle('appBuildError'))
	appBuildError = false;

	@Property(eventToggle('databaseBackup'))
	databaseBackup = false;

	@Property(eventToggle('volumeBackup'))
	volumeBackup = false;

	@Property(eventToggle('serverThreshold'))
	serverThreshold = false;

	@Property(eventToggle('serviceCrashed'))
	serviceCrashed = false;

	@Property(eventToggle('serviceUnhealthy'))
	serviceUnhealthy = false;

	@Property(eventToggle('machineOffline'))
	machineOffline = false;

	@Property(eventToggle('scheduleFailed'))
	scheduleFailed = false;

	@Property(eventToggle('backupMissing'))
	backupMissing = false;

	@Property(eventToggle('billingLowBalance'))
	billingLowBalance = false;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
