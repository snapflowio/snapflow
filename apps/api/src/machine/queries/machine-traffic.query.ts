/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const CLEAR_PREVIOUS_MONTH_TRAFFIC_CAPS_SQL = `UPDATE machine_listing SET "trafficCapReachedAt" = NULL
	WHERE "trafficCapReachedAt" < date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`;

export async function clearPreviousMonthTrafficCaps(
	manager: EntityManager
): Promise<void> {
	await manager.execute(CLEAR_PREVIOUS_MONTH_TRAFFIC_CAPS_SQL);
}
