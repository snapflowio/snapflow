/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import type { PlacementPrice } from '../../../marketplace/entities/placement-price.entity';

export type MachineOrderRow = Pick<
	PlacementPrice,
	| 'workloadId'
	| 'supplyVcpuHourMicroUsd'
	| 'supplyMemoryGibHourMicroUsd'
	| 'supplyGpuHourMicroUsd'
	| 'supplyDiskGibMonthMicroUsd'
	| 'endedAt'
> & { placementPriceId: string; fundedThrough: Date };

type MachineOrderDatabaseRow = Omit<
	MachineOrderRow,
	'endedAt' | 'fundedThrough'
> & { endedAt: unknown; fundedThrough: unknown };

function optionalTimestamp(databaseValue: unknown): Date | null {
	return databaseValue === null ? null : parseDatabaseTimestamp(databaseValue);
}

export async function machineOrders(
	manager: EntityManager,
	machineId: string,
	endedAfter: Date
): Promise<MachineOrderRow[]> {
	const rows = await manager.execute<MachineOrderDatabaseRow[]>(
		`SELECT price.id AS "placementPriceId",
			price."workloadId",
			price."supplyVcpuHourMicroUsd"::text AS "supplyVcpuHourMicroUsd",
			price."supplyMemoryGibHourMicroUsd"::text AS "supplyMemoryGibHourMicroUsd",
			price."supplyGpuHourMicroUsd"::text AS "supplyGpuHourMicroUsd",
			price."supplyDiskGibMonthMicroUsd"::text AS "supplyDiskGibMonthMicroUsd",
			price."endedAt",
			channel."coveredAt" AS "fundedThrough"
		 FROM placement_price price
		 JOIN payment_channel_charge charge ON charge."placementPriceId" = price.id
		 JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
		 WHERE price."machineId" = ?
		   AND (price."endedAt" IS NULL OR price."endedAt" > ?)
		 ORDER BY price."startedAt", price.id`,
		[machineId, endedAfter]
	);
	return rows.map((row) => ({
		...row,
		endedAt: optionalTimestamp(row.endedAt),
		fundedThrough: parseDatabaseTimestamp(row.fundedThrough),
	}));
}
