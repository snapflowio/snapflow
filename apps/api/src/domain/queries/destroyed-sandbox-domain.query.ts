/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';

const DELETE_DESTROYED_SANDBOX_DOMAINS_SQL = `DELETE FROM domain d
	USING workload w
	WHERE w.id = d."sandboxId" AND w."desiredState" = ?`;

export async function deleteDestroyedSandboxDomains(
	manager: EntityManager
): Promise<void> {
	await manager.execute(DELETE_DESTROYED_SANDBOX_DOMAINS_SQL, [
		WorkloadDesiredState.DESTROYED,
	]);
}
