/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';

const WORKLOADS_WITH_SECRETS_SQL = `select distinct "workloadId" from "workload_secret_binding" where "workloadId" = any(array[?]::varchar[])
	union select "id" as "workloadId" from "workload" where "id" = any(array[?]::varchar[]) and "encryptedSecretEnv" is not null`;
const WORKLOAD_SECRET_ENV_SQL =
	'select "encryptedSecretEnv" from "workload" where "id" = ?';

const ACTIVE_SANDBOX_BINDING_SQL = `select exists (
		select 1
		from "workload_secret_binding" as "binding"
		inner join "workload" on "workload"."id" = "binding"."workloadId"
		where "binding"."organizationId" = ?
			and "binding"."secretId" = ?
			and "workload"."desiredState" <> ?
	) as "exists"`;

const REVOKED_BINDING_SQL = `select "binding"."environmentName", "binding"."secretVersion", "secret"."name" as "secretName"
	from "workload_secret_binding" as "binding"
	inner join "secret_version" as "version" on "version"."id" = "binding"."secretVersionId"
	inner join "secret" on "secret"."id" = "binding"."secretId"
	where "binding"."workloadId" = ? and "version"."revokedAt" is not null
	order by "binding"."environmentName" limit 1`;

export interface RevokedSecretBinding {
	environmentName: string;
	secretVersion: number;
	secretName: string;
}

export async function revokedSecretBinding(
	manager: EntityManager,
	workloadId: string
): Promise<RevokedSecretBinding | undefined> {
	const [binding] = await manager.execute<RevokedSecretBinding[]>(
		REVOKED_BINDING_SQL,
		[workloadId]
	);
	return binding;
}

export async function workloadIdsWithSecrets(
	manager: EntityManager,
	workloadIds: readonly string[]
): Promise<ReadonlySet<string>> {
	if (workloadIds.length === 0) return new Set();
	const rows = await manager.execute<{ workloadId: string }[]>(
		WORKLOADS_WITH_SECRETS_SQL,
		[workloadIds, workloadIds]
	);
	return new Set(rows.map(({ workloadId }) => workloadId));
}

export async function usesManagedSecrets(
	manager: EntityManager,
	workloadId: string
): Promise<boolean> {
	const sandbox = await manager.findOne(
		Sandbox,
		{ id: workloadId },
		{ fields: ['usesSecrets'] }
	);
	return sandbox?.usesSecrets ?? true;
}

export async function workloadSecretEnvelope(
	manager: EntityManager,
	workloadId: string
): Promise<string | null> {
	const rows = await manager.execute<{ encryptedSecretEnv: string | null }[]>(
		WORKLOAD_SECRET_ENV_SQL,
		[workloadId]
	);
	return rows[0]?.encryptedSecretEnv ?? null;
}

export async function hasActiveSandboxBinding(
	manager: EntityManager,
	organizationId: string,
	secretId: string
): Promise<boolean> {
	const rows = await manager.execute<{ exists: boolean }[]>(
		ACTIVE_SANDBOX_BINDING_SQL,
		[organizationId, secretId, WorkloadDesiredState.DESTROYED]
	);
	return rows[0]?.exists ?? false;
}
