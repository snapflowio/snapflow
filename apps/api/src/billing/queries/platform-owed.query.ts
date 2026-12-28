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
import { withConsumptionTax } from '../utils/billing-profile/consumption-tax.util';

export interface PlatformOwed {
	unpostedMicroUsd: MicroUsd;
	owedMicroUsd: MicroUsd;
}

const PLATFORM_OWED_SQL = `SELECT COALESCE((
		SELECT charge."owedMicroUsd"
		FROM storage_charge charge
		WHERE charge."organizationId" = ?
		ORDER BY charge."serviceHour" DESC
		LIMIT 1
	), 0)::text AS unposted, COALESCE((
		SELECT SUM(GREATEST(channel."chargedMicroUsd" - channel."unsignedWrittenOffMicroUsd" - channel."issuedMicroUsd", 0))
		FROM payment_channel channel
		WHERE channel."customerOrganizationId" = ?
	), 0)::text AS unissued`;

export async function platformOwed(
	manager: EntityManager,
	organizationId: string,
	taxRateBasisPoints: number | null
): Promise<PlatformOwed> {
	const [row] = await manager.execute<{ unposted: string; unissued: string }[]>(
		PLATFORM_OWED_SQL,
		[organizationId, organizationId]
	);
	const unpostedMicroUsd = MicroUsd.parse(row.unposted);
	return {
		unpostedMicroUsd,
		owedMicroUsd: withConsumptionTax(unpostedMicroUsd, taxRateBasisPoints).add(
			MicroUsd.parse(row.unissued)
		),
	};
}
