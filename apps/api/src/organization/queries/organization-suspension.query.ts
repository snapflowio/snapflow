/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	DEFAULT_SUSPENSION_CLEANUP_GRACE_PERIOD_HOURS,
	ORGANIZATION_ROLE,
	ORGANIZATION_ROLE_SEPARATOR,
} from '@snapflow/organization-access';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	ORGANIZATION_SUSPENSION_DISPLAY_ORDER,
	ORGANIZATION_SUSPENSION_KIND_REASON,
} from '../constants/organization-suspension.constants';
import { Organization } from '../entities/organization.entity';
import { OrganizationSuspension } from '../entities/organization-suspension.entity';
import { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';

const STALE_CONTRACT_ENDED_SQL = `SELECT suspension."organizationId" AS "organizationId"
	FROM organization_suspension suspension
	JOIN organization ON organization.id = suspension."organizationId"
	WHERE suspension.kind = ?
	  AND organization."deletedAt" IS NULL
	  AND (?::boolean OR suspension."organizationId" = ANY(ARRAY[?]::uuid[]))
	  AND (?::uuid IS NULL OR suspension."organizationId" > ?::uuid)
	  AND EXISTS (
		SELECT 1
		FROM member AS owner
		WHERE owner."organizationId" = organization.id
		  AND ? = ANY(string_to_array(owner.role, ?))
	  )
	  AND NOT EXISTS (
		SELECT 1
		FROM member AS owner
		JOIN account_closure closure
		  ON closure."userId" = owner."userId"
		 AND closure."contractEndedAt" IS NOT NULL
		WHERE owner."organizationId" = organization.id
		  AND ? = ANY(string_to_array(owner.role, ?))
		  AND NOT EXISTS (
			SELECT 1
			FROM member AS co_owner
			WHERE co_owner."organizationId" = organization.id
			  AND co_owner."userId" <> owner."userId"
			  AND ? = ANY(string_to_array(co_owner.role, ?))
		  )
	  )
	ORDER BY suspension."organizationId"
	LIMIT ?`;

export interface SuspensionTerms {
	readonly reason?: string | null;
	readonly until?: Date | null;
	readonly cleanupGracePeriodHours?: number;
}

export interface SuspensionPlacement {
	readonly terms?: SuspensionTerms;
	readonly restart?: boolean;
}

function isActive(suspension: OrganizationSuspension, now: Date): boolean {
	return suspension.suspendedUntil === null || suspension.suspendedUntil > now;
}

function cleanupDueAt(suspension: OrganizationSuspension): number {
	return (
		suspension.suspendedAt.getTime() +
		suspension.cleanupGracePeriodHours * MILLISECONDS_PER_HOUR
	);
}

function displayRank(suspension: OrganizationSuspension): number {
	return ORGANIZATION_SUSPENSION_DISPLAY_ORDER.indexOf(suspension.kind);
}

function latestEnd(active: readonly OrganizationSuspension[]): Date | null {
	let latest: Date | null = null;
	for (const { suspendedUntil } of active) {
		if (suspendedUntil === null) return null;
		if (latest === null || suspendedUntil > latest) latest = suspendedUntil;
	}
	return latest;
}

async function lockOrganizations(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Organization[]> {
	const ids = [...new Set(organizationIds)];
	if (ids.length === 0) return [];
	await manager.execute(
		`SELECT organization.id
		 FROM organization
		 WHERE organization.id = ANY(ARRAY[?]::uuid[])
		 ORDER BY organization.id
		 FOR NO KEY UPDATE`,
		[ids]
	);
	return manager.find(
		Organization,
		{ id: { $in: ids } },
		{ orderBy: { id: 'asc' }, refresh: true }
	);
}

async function projectSuspensions(
	manager: EntityManager,
	organizations: readonly Organization[],
	now: Date
): Promise<void> {
	await manager.flush();
	const suspensions = await manager.find(
		OrganizationSuspension,
		{ organizationId: { $in: organizations.map(({ id }) => id) } },
		{ refresh: true }
	);
	const byOrganization = Map.groupBy(
		suspensions,
		({ organizationId }) => organizationId
	);
	for (const organization of organizations) {
		const held = byOrganization.get(organization.id) ?? [];
		const active = held.filter((suspension) => isActive(suspension, now));
		for (const suspension of held) {
			if (!isActive(suspension, now)) manager.remove(suspension);
		}
		const [shown] = active.toSorted(
			(left, right) => displayRank(left) - displayRank(right)
		);
		const [firstCleanup] = active.toSorted(
			(left, right) => cleanupDueAt(left) - cleanupDueAt(right)
		);
		if (!shown || !firstCleanup) {
			manager.assign(organization, {
				suspended: false,
				suspendedAt: null,
				suspendedUntil: null,
				suspensionReason: null,
			});
			continue;
		}
		manager.assign(organization, {
			suspended: true,
			suspendedAt: firstCleanup.suspendedAt,
			suspendedUntil: latestEnd(active),
			suspensionReason: shown.reason,
			suspensionCleanupGracePeriodHours: firstCleanup.cleanupGracePeriodHours,
		});
	}
	await manager.flush();
}

export async function placeSuspensions(
	manager: EntityManager,
	organizationIds: readonly string[],
	kind: OrganizationSuspensionKind,
	{ terms = {}, restart = false }: SuspensionPlacement = {}
): Promise<string[]> {
	if (organizationIds.length === 0) return [];
	const organizations = await lockOrganizations(manager, organizationIds);
	const now = await databaseNow(manager);
	const held = new Map(
		(
			await manager.find(
				OrganizationSuspension,
				{ organizationId: { $in: organizations.map(({ id }) => id) }, kind },
				{ refresh: true }
			)
		).map((suspension) => [suspension.organizationId, suspension])
	);
	const fields = {
		reason: terms.reason ?? ORGANIZATION_SUSPENSION_KIND_REASON[kind],
		suspendedUntil: terms.until ?? null,
		cleanupGracePeriodHours:
			terms.cleanupGracePeriodHours ??
			DEFAULT_SUSPENSION_CLEANUP_GRACE_PERIOD_HOURS,
	};
	const placed: string[] = [];
	for (const organization of organizations) {
		const existing = held.get(organization.id);
		if (existing && isActive(existing, now) && !restart) {
			manager.assign(existing, { suspendedUntil: fields.suspendedUntil });
			continue;
		}
		if (existing) {
			manager.assign(existing, { ...fields, suspendedAt: now });
		} else {
			manager.create(OrganizationSuspension, {
				...fields,
				organizationId: organization.id,
				kind,
				suspendedAt: now,
			});
		}
		placed.push(organization.id);
	}
	await projectSuspensions(manager, organizations, now);
	return placed;
}

export async function liftSuspensions(
	manager: EntityManager,
	organizationIds: readonly string[],
	kinds: readonly OrganizationSuspensionKind[]
): Promise<string[]> {
	if (organizationIds.length === 0 || kinds.length === 0) return [];
	const organizations = await lockOrganizations(manager, organizationIds);
	const held = await manager.find(
		OrganizationSuspension,
		{
			organizationId: { $in: organizations.map(({ id }) => id) },
			kind: { $in: [...kinds] },
		},
		{ refresh: true }
	);
	if (held.length === 0) return [];
	for (const suspension of held) manager.remove(suspension);
	const lifted = new Set(held.map(({ organizationId }) => organizationId));
	await projectSuspensions(
		manager,
		organizations.filter(({ id }) => lifted.has(id)),
		await databaseNow(manager)
	);
	return [...lifted];
}

export async function refreshSuspensions(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<void> {
	const organizations = await lockOrganizations(manager, organizationIds);
	await projectSuspensions(manager, organizations, await databaseNow(manager));
}

export async function organizationsWithExpiredSuspension(
	manager: EntityManager,
	after: string | null,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`SELECT DISTINCT suspension."organizationId"
		 FROM organization_suspension suspension
		 WHERE suspension."suspendedUntil" <= transaction_timestamp()
		   AND (?::uuid IS NULL OR suspension."organizationId" > ?::uuid)
		 ORDER BY suspension."organizationId"
		 LIMIT ?`,
		[after, after, limit]
	);
	return rows.map(({ organizationId }) => organizationId);
}

export async function activeSuspensionKindsByOrganization(
	manager: EntityManager,
	organizationIds: readonly string[],
	now: Date
): Promise<Map<string, OrganizationSuspensionKind[]>> {
	const held = await manager.find(
		OrganizationSuspension,
		{
			organizationId: { $in: [...organizationIds] },
			$or: [{ suspendedUntil: null }, { suspendedUntil: { $gt: now } }],
		},
		{ fields: ['organizationId', 'kind'] }
	);
	const kinds = new Map<string, OrganizationSuspensionKind[]>();
	for (const { organizationId, kind } of held) {
		kinds.set(organizationId, [...(kinds.get(organizationId) ?? []), kind]);
	}
	return kinds;
}

export async function activeSuspensionKinds(
	manager: EntityManager,
	organizationId: string,
	now: Date
): Promise<OrganizationSuspensionKind[]> {
	const kinds = await activeSuspensionKindsByOrganization(
		manager,
		[organizationId],
		now
	);
	return kinds.get(organizationId) ?? [];
}

export async function organizationsHoldingSuspension(
	manager: EntityManager,
	kind: OrganizationSuspensionKind,
	organizationIds?: readonly string[]
): Promise<string[]> {
	const held = await manager.find(
		OrganizationSuspension,
		{
			kind,
			...(organizationIds
				? { organizationId: { $in: [...organizationIds] } }
				: {}),
		},
		{ fields: ['organizationId'] }
	);
	return held.map(({ organizationId }) => organizationId);
}

export async function organizationsWronglyContractEnded(
	manager: EntityManager,
	organizationIds: readonly string[] | null,
	after: string | null,
	limit: number
): Promise<string[]> {
	const owner = [ORGANIZATION_ROLE.OWNER, ORGANIZATION_ROLE_SEPARATOR];
	const rows = await manager.execute<{ organizationId: string }[]>(
		STALE_CONTRACT_ENDED_SQL,
		[
			OrganizationSuspensionKind.CONTRACT_ENDED,
			organizationIds === null,
			[...(organizationIds ?? [])],
			after,
			after,
			...owner,
			...owner,
			...owner,
			limit,
		]
	);
	return rows.map(({ organizationId }) => organizationId);
}
