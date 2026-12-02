/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Sandbox } from '../entities/sandbox.entity';
import type { SandboxLastActivity } from '../entities/sandbox-last-activity.entity';

export type SandboxActivityUpdate = Pick<
	SandboxLastActivity,
	'lastActivityAt'
> & {
	sandboxId: Sandbox['id'];
};

export async function upsertSandboxLastActivity(
	manager: EntityManager,
	values: readonly SandboxActivityUpdate[]
): Promise<void> {
	const placeholders = values.map(() => '(?, ?)').join(', ');
	const parameters = values.flatMap(({ sandboxId, lastActivityAt }) => [
		sandboxId,
		lastActivityAt,
	]);
	await manager.execute(
		`INSERT INTO sandbox_last_activity ("sandboxId", "lastActivityAt")
		 VALUES ${placeholders}
		 ON CONFLICT ("sandboxId") DO UPDATE
		 SET "lastActivityAt" = EXCLUDED."lastActivityAt"
		 WHERE sandbox_last_activity."lastActivityAt" < EXCLUDED."lastActivityAt"`,
		parameters
	);
}
