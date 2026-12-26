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
import {
	DELIVERY_TARGET_CHECK,
	DeliveryTarget,
	type DeliveryTargetDefaults,
} from '../../delivery/entities/delivery-target.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { WEBHOOK_LIMITS } from '../constants/webhook.constants';
import type { SubscribableWebhookEventType } from '../enums/webhook-event-type.enum';

@Entity({ tableName: 'webhook_endpoint' })
@Index({
	name: 'IDX_webhook_endpoint_organization_created',
	properties: ['organizationId', 'createdAt'],
})
@Check({
	name: 'CHK_webhook_endpoint_disabled_reason',
	expression: DELIVERY_TARGET_CHECK.DISABLED_REASON,
})
@Check({
	name: 'CHK_webhook_endpoint_enabled_state',
	expression: DELIVERY_TARGET_CHECK.ENABLED_STATE,
})
@Check({
	name: 'CHK_webhook_endpoint_failure',
	expression: DELIVERY_TARGET_CHECK.FAILURE,
})
@Check({
	name: 'CHK_webhook_endpoint_secret_version',
	expression: '"secretVersion" > 0',
})
export class WebhookEndpoint extends DeliveryTarget {
	[OptionalProps]?: DeliveryTargetDefaults;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_webhook_endpoint_organization',
	})
	organizationId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${WEBHOOK_LIMITS.URL_MAX_LENGTH})`,
	})
	url: string;

	@Property({
		type: 'string',
		columnType: `varchar(${WEBHOOK_LIMITS.DESCRIPTION_MAX_LENGTH})`,
		nullable: true,
	})
	description: string | null;

	@Property({
		type: 'string[]',
		columnType: 'text[]',
		fieldName: 'eventTypes',
	})
	eventTypes: SubscribableWebhookEventType[];

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'secretVersion',
	})
	secretVersion: number;

	@Property({
		type: 'string',
		columnType: 'text',
		fieldName: 'encryptedSecret',
		lazy: true,
		hidden: true,
	})
	encryptedSecret: string;

	@Property({
		type: 'string',
		columnType: 'text',
		fieldName: 'previousEncryptedSecret',
		nullable: true,
		lazy: true,
		hidden: true,
	})
	previousEncryptedSecret: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'previousSecretExpiresAt',
		nullable: true,
	})
	previousSecretExpiresAt: Date | null;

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
