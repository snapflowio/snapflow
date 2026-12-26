/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { DeliveryTarget } from '../entities/delivery-target.entity';
import { DeliveryTargetDisabledReason } from '../enums/delivery-target-disabled-reason.enum';

const markFailingSql = (table: string) => `
	UPDATE "${table}"
	SET "failingSince" = COALESCE("failingSince", ?),
		"lastError" = ?,
		"updatedAt" = ?
	WHERE id = ?`;

const disableFailingSql = (table: string) => `
	UPDATE "${table}"
	SET enabled = false,
		"disabledReason" = ?,
		"disabledAt" = ?,
		"updatedAt" = ?
	WHERE id = ?
	  AND enabled
	  AND "failingSince" <= ?
	RETURNING id`;

export async function recordDeliveryTargetFailure(
	manager: EntityManager,
	target: EntityClass<DeliveryTarget>,
	params: Readonly<{
		targetId: string;
		error: string;
		now: Date;
		failingSinceCutoff: Date;
	}>
): Promise<{ disabled: boolean }> {
	const { tableName } = manager.getMetadata(target);
	const { targetId, error, now, failingSinceCutoff } = params;
	await manager.execute(markFailingSql(tableName), [now, error, now, targetId]);
	const disabled = await manager.execute<{ id: string }[]>(
		disableFailingSql(tableName),
		[
			DeliveryTargetDisabledReason.FAILING,
			now,
			now,
			targetId,
			failingSinceCutoff,
		]
	);
	return { disabled: disabled.length > 0 };
}
