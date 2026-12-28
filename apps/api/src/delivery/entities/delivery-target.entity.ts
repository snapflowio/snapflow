/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import {
	booleanColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { DeliveryTargetDisabledReason } from '../enums/delivery-target-disabled-reason.enum';

export type DeliveryTargetDefaults =
	| 'enabled'
	| 'disabledReason'
	| 'disabledAt'
	| 'failingSince'
	| 'lastError'
	| 'lastSucceededAt';

export const DELIVERY_TARGET_CHECK = {
	DISABLED_REASON: `"disabledReason" is null or "disabledReason" in (${sqlValueList(DeliveryTargetDisabledReason)})`,
	ENABLED_STATE:
		'("enabled" and "disabledReason" is null and "disabledAt" is null) or (not "enabled" and "disabledReason" is not null and "disabledAt" is not null)',
	FAILURE: '("failingSince" is null) = ("lastError" is null)',
} as const;

@Entity({ abstract: true })
export abstract class DeliveryTarget {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	abstract organizationId: string;

	@Property({ ...booleanColumn('enabled'), default: true })
	enabled = true;

	@Property(nullableColumn(varcharColumn('disabledReason')))
	disabledReason: DeliveryTargetDisabledReason | null = null;

	@Property(nullableColumn(timestampColumn('disabledAt')))
	disabledAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('failingSince')))
	failingSince: Date | null = null;

	@Property(nullableColumn(textColumn('lastError')))
	lastError: string | null = null;

	@Property(nullableColumn(timestampColumn('lastSucceededAt')))
	lastSucceededAt: Date | null = null;
}
