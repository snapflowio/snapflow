/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';

const SANDBOXES_WITH_SECRETS_SQL =
	'select distinct "sandboxId" from "sandbox_secret_binding" where "sandboxId" = any(array[?]::varchar[])';

const ACTIVE_SANDBOX_BINDING_SQL = `select exists (
		select 1
		from "sandbox_secret_binding" as "binding"
		inner join "sandbox" on "sandbox"."id" = "binding"."sandboxId"
		where "binding"."organizationId" = ?
			and "binding"."secretId" = ?
			and "sandbox"."desiredState" <> ?
	) as "exists"`;

export async function sandboxIdsWithSecrets(
	manager: EntityManager,
	sandboxIds: readonly string[]
): Promise<ReadonlySet<string>> {
	if (sandboxIds.length === 0) return new Set();
	const rows = await manager.execute<{ sandboxId: string }[]>(
		SANDBOXES_WITH_SECRETS_SQL,
		[sandboxIds]
	);
	return new Set(rows.map(({ sandboxId }) => sandboxId));
}

export async function hasActiveSandboxBinding(
	manager: EntityManager,
	organizationId: string,
	secretId: string
): Promise<boolean> {
	const rows = await manager.execute<{ exists: boolean }[]>(
		ACTIVE_SANDBOX_BINDING_SQL,
		[organizationId, secretId, SandboxDesiredState.DESTROYED]
	);
	return rows[0]?.exists ?? false;
}
