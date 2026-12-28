/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { parseDatabaseTimestamp } from '../../infra/database/utils/database-time.util';

const LAST_STORAGE_CHARGES_SQL = `SELECT last."organizationId", last."serviceHour", last."storedBytes"::text,
		last."owedMicroUsd"::text
	FROM organization
	CROSS JOIN LATERAL (
		SELECT charge."organizationId", charge."serviceHour", charge."storedBytes",
			charge."owedMicroUsd"
		FROM storage_charge charge
		WHERE charge."organizationId" = organization.id
		ORDER BY charge."serviceHour" DESC
		LIMIT 1
	) last
	WHERE organization."deletedAt" IS NULL
	  AND (?::uuid IS NULL OR organization.id = ?::uuid)`;

export interface LastStorageCharge {
	serviceHour: Date;
	storedBytes: bigint;
	owedMicroUsd: MicroUsd;
}

export async function lastStorageCharges(
	manager: EntityManager,
	organizationId: string | null = null
): Promise<Map<string, LastStorageCharge>> {
	const rows = await manager.execute<
		{
			organizationId: string;
			serviceHour: string;
			storedBytes: string;
			owedMicroUsd: string;
		}[]
	>(LAST_STORAGE_CHARGES_SQL, [organizationId, organizationId]);
	return new Map(
		rows.map((row) => [
			row.organizationId,
			{
				serviceHour: parseDatabaseTimestamp(row.serviceHour),
				storedBytes: BigInt(row.storedBytes),
				owedMicroUsd: MicroUsd.parse(row.owedMicroUsd),
			},
		])
	);
}
