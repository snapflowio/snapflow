/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import type { Edge } from '../entities/edge.entity';
import type { Exposure } from '../entities/exposure.entity';
import type { ExposureBackend } from '../entities/exposure-backend.entity';
import type { ManagedHostname } from '../entities/managed-hostname.entity';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { ManagedHostnameKind } from '../enums/managed-hostname-kind.enum';

const { PENDING, ACTIVE } = EXPOSURE_BACKEND_STATE;

const routeKey = (alias: string) =>
	`coalesce(${alias}."domainId", ${alias}."exposureId")`;

const servingSql = (scope: string) => `SELECT
		DISTINCT ON (exposure."dnsHostname", exposure.id)
		exposure."dnsHostname" AS hostname, exposure.id AS "exposureId",
		exposure."domainId", backend.id AS "backendId", backend.state,
		backend."edgeId", edge."publicHost"
	FROM exposure
	JOIN exposure_backend backend ON backend."exposureId" = exposure.id
		AND backend."exposureGeneration" = exposure.generation
		AND backend.state IN (${sqlValueList([PENDING, ACTIVE])})
		AND backend."edgeAcknowledgedAt" IS NOT NULL
		AND backend."machineAcknowledgedAt" IS NOT NULL
		AND backend."leaseExpiresAt" > now()
	JOIN network_edge edge ON edge.id = backend."edgeId"
	WHERE exposure."desiredState" = '${EXPOSURE_DESIRED_STATE.ACTIVE}'
		AND exposure."dnsHostname" ${scope}
		AND (backend.state = '${ACTIVE}'
			OR backend."cutoverStartedAt" IS NOT NULL
			OR NOT EXISTS (
				SELECT 1 FROM exposure_backend predecessor
				WHERE predecessor."exposureId" = backend."exposureId"
					AND predecessor.id <> backend.id
					AND predecessor.state = '${ACTIVE}'
					AND predecessor."machineId" = backend."machineId"
					AND predecessor."assignmentGeneration" = backend."assignmentGeneration"
			))
	ORDER BY exposure."dnsHostname", exposure.id,
		(backend.state = '${PENDING}') DESC, backend."createdAt" DESC, backend.id`;

const dnsMovesSql = (scope: string) => `WITH wanted AS (
		SELECT DISTINCT ON (managed.id) managed.id, managed.hostname,
			managed."targetHost" AS "currentHost", managed.attempt,
			managed."retryAt", candidate."publicHost" AS "targetHost"
		FROM managed_hostname managed
		JOIN (
			SELECT serving.hostname, serving."publicHost",
				count(DISTINCT ${routeKey('serving')}) AS routes,
				bool_or(serving.state = '${ACTIVE}') AS active
			FROM (${servingSql(scope)}) serving
			GROUP BY serving.hostname, serving."publicHost"
		) candidate ON candidate.hostname = managed.hostname
		WHERE managed.kind = '${ManagedHostnameKind.DNS_RECORD}'
		ORDER BY managed.id, candidate.routes DESC,
			(candidate."publicHost" IS NOT DISTINCT FROM managed."targetHost") DESC,
			candidate.active DESC, candidate."publicHost"
	)
	SELECT id, hostname, "currentHost", attempt, "targetHost"
	FROM wanted
	WHERE ("targetHost" IS DISTINCT FROM "currentHost" OR attempt > 0)`;

const DUE_DNS_MOVES_SQL = `${dnsMovesSql('IS NOT NULL')}
		AND ("retryAt" IS NULL OR "retryAt" <= now())
	ORDER BY "retryAt" ASC NULLS FIRST, id ASC
	LIMIT ?`;

const DNS_MOVE_SQL = dnsMovesSql('= ?');

const readyBackendsSql = (
	scope: string
) => `WITH serving AS MATERIALIZED (${servingSql(scope)})
	SELECT own."backendId" AS id
	FROM serving own
	JOIN managed_hostname managed ON managed.hostname = own.hostname
		AND managed.kind = '${ManagedHostnameKind.DNS_RECORD}'
	WHERE own.state = '${PENDING}'
		AND EXISTS (
			SELECT 1 FROM serving target
			WHERE target.hostname = own.hostname
				AND target."publicHost" = managed."targetHost"
				AND ${routeKey('target')} = ${routeKey('own')}
		)`;

const ALL_READY_BACKENDS_SQL = `${readyBackendsSql('IS NOT NULL')}
	ORDER BY own."backendId"
	LIMIT ?`;

const READY_AMONG_BACKENDS_SQL = `${readyBackendsSql(`IN (
			SELECT routed."dnsHostname" FROM exposure routed
			JOIN exposure_backend candidate ON candidate."exposureId" = routed.id
			WHERE candidate.id = ANY(ARRAY[?]::uuid[])
		)`)}
		AND own."backendId" = ANY(ARRAY[?]::uuid[])`;

const SHARED_HOST_EDGE_SQL = `SELECT serving."edgeId" AS id
	FROM (${servingSql('= ?')}) serving
	JOIN managed_hostname managed ON managed.hostname = serving.hostname
		AND managed.kind = '${ManagedHostnameKind.DNS_RECORD}'
		AND managed."targetHost" = serving."publicHost"
	WHERE serving."exposureId" <> ?
	LIMIT 1`;

export type DnsMove = Pick<ManagedHostname, 'id' | 'hostname' | 'attempt'> & {
	currentHost: ManagedHostname['targetHost'];
	targetHost: Edge['publicHost'];
};

export function dueDnsMoves(
	manager: EntityManager,
	limit: number
): Promise<DnsMove[]> {
	return manager.execute<DnsMove[]>(DUE_DNS_MOVES_SQL, [limit]);
}

export async function dnsMove(
	manager: EntityManager,
	hostname: string
): Promise<DnsMove | null> {
	const [move] = await manager.execute<DnsMove[]>(DNS_MOVE_SQL, [hostname]);
	return move ?? null;
}

export async function dnsReadyBackendIds(
	manager: EntityManager,
	backendIds: readonly string[]
): Promise<Set<string>> {
	if (backendIds.length === 0) return new Set();
	const rows = await manager.execute<Pick<ExposureBackend, 'id'>[]>(
		READY_AMONG_BACKENDS_SQL,
		[[...backendIds], [...backendIds]]
	);
	return new Set(rows.map(({ id }) => id));
}

export async function activatableBackendIds(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<Pick<ExposureBackend, 'id'>[]>(
		ALL_READY_BACKENDS_SQL,
		[limit]
	);
	return rows.map(({ id }) => id);
}

export async function sharedHostEdgeId(
	manager: EntityManager,
	{ id, dnsHostname }: Pick<Exposure, 'id' | 'dnsHostname'>
): Promise<string | null> {
	if (!dnsHostname) return null;
	const [edge] = await manager.execute<Pick<Edge, 'id'>[]>(
		SHARED_HOST_EDGE_SQL,
		[dnsHostname, id]
	);
	return edge?.id ?? null;
}
