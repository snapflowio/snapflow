/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { CHARGE_IS_UNCOVERED_SQL } from '../channels/charge-amounts.query';

export async function lockUncoveredChargeIds(
	manager: EntityManager,
	paymentChannelId: string,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT charge.id
		 FROM payment_channel_charge charge
		 WHERE charge."paymentChannelId" = ? AND ${CHARGE_IS_UNCOVERED_SQL}
		 ORDER BY charge."startedAt" ASC, charge.id ASC
		 LIMIT ?
		 FOR UPDATE`,
		[paymentChannelId, limit]
	);
	return rows.map(({ id }) => id);
}
