/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { isValidUuid } from '../../common/utils/uuid.util';
import type { ScopedProjectLocation } from '../utils/project-scope.util';

export interface ServiceLocation {
	projectId: string;
	environmentId: string;
	serviceId: string;
}

export interface EnvironmentLocation {
	projectId: string;
	environmentId: string;
}

const PROJECT_LOCATION_SQL = `SELECT "organizationId", id AS "projectId"
	FROM project WHERE id = ?`;

const ENVIRONMENT_LOCATION_SQL = `SELECT "organizationId", "projectId", id AS "environmentId"
	FROM environment WHERE id = ?`;

const SERVICE_LOCATIONS_SQL = `SELECT s.id AS "ownerId", s."organizationId", e."projectId", s."environmentId", s.id AS "serviceId"
	FROM service s
	JOIN environment e ON e.id = s."environmentId"
	WHERE s.id IN (?)`;

const SANDBOX_LOCATIONS_SQL = `SELECT sandbox.id AS "ownerId", sandbox."organizationId", environment."projectId", sandbox."environmentId"
	FROM sandbox
	LEFT JOIN environment ON environment.id = sandbox."environmentId"
	WHERE sandbox.id IN (?)`;

const ORGANIZATION_PROJECT_IDS_SQL = `SELECT id FROM project
	WHERE "organizationId" = ? AND id IN (?)`;

const PROJECT_ENVIRONMENTS_SQL = `SELECT "projectId", id AS "environmentId"
	FROM environment
	WHERE "organizationId" = ? AND "projectId" IN (?)`;

const PROJECT_SERVICES_SQL = `SELECT e."projectId", s."environmentId", s.id AS "serviceId"
	FROM service s
	JOIN environment e ON e.id = s."environmentId"
	WHERE s."organizationId" = ? AND e."projectId" IN (?)`;

export async function firstProjectLocation(
	manager: EntityManager,
	sql: string,
	id: string
): Promise<ScopedProjectLocation | null> {
	if (!isValidUuid(id)) return null;
	const rows = await manager.execute<ScopedProjectLocation[]>(sql, [id]);
	return rows[0] ?? null;
}

export function projectLocation(
	manager: EntityManager,
	projectId: string
): Promise<ScopedProjectLocation | null> {
	return firstProjectLocation(manager, PROJECT_LOCATION_SQL, projectId);
}

export function environmentLocation(
	manager: EntityManager,
	environmentId: string
): Promise<ScopedProjectLocation | null> {
	return firstProjectLocation(manager, ENVIRONMENT_LOCATION_SQL, environmentId);
}

async function ownerLocations(
	manager: EntityManager,
	sql: string,
	ownerIds: readonly string[]
): Promise<Map<string, ScopedProjectLocation>> {
	const ids = [...new Set(ownerIds)].filter(isValidUuid);
	if (ids.length === 0) return new Map();
	const rows = await manager.execute<
		(ScopedProjectLocation & { ownerId: string })[]
	>(sql, [ids]);
	return new Map(rows.map(({ ownerId, ...location }) => [ownerId, location]));
}

export function serviceLocations(
	manager: EntityManager,
	serviceIds: readonly string[]
): Promise<Map<string, ScopedProjectLocation>> {
	return ownerLocations(manager, SERVICE_LOCATIONS_SQL, serviceIds);
}

export async function serviceLocation(
	manager: EntityManager,
	serviceId: string
): Promise<ScopedProjectLocation | null> {
	const locations = await serviceLocations(manager, [serviceId]);
	return locations.get(serviceId) ?? null;
}

export function sandboxLocations(
	manager: EntityManager,
	sandboxIds: readonly string[]
): Promise<Map<string, ScopedProjectLocation>> {
	return ownerLocations(manager, SANDBOX_LOCATIONS_SQL, sandboxIds);
}

export async function sandboxLocation(
	manager: EntityManager,
	sandboxId: string
): Promise<ScopedProjectLocation | null> {
	const locations = await sandboxLocations(manager, [sandboxId]);
	return locations.get(sandboxId) ?? null;
}

export async function organizationProjectIds(
	manager: EntityManager,
	organizationId: string,
	projectIds: readonly string[]
): Promise<string[]> {
	if (projectIds.length === 0) return [];
	const rows = await manager.execute<{ id: string }[]>(
		ORGANIZATION_PROJECT_IDS_SQL,
		[organizationId, [...projectIds]]
	);
	return rows.map(({ id }) => id);
}

export function projectEnvironments(
	manager: EntityManager,
	organizationId: string,
	projectIds: readonly string[]
): Promise<EnvironmentLocation[]> {
	if (projectIds.length === 0) return Promise.resolve([]);
	return manager.execute<EnvironmentLocation[]>(PROJECT_ENVIRONMENTS_SQL, [
		organizationId,
		[...projectIds],
	]);
}

export function projectServices(
	manager: EntityManager,
	organizationId: string,
	projectIds: readonly string[]
): Promise<ServiceLocation[]> {
	if (projectIds.length === 0) return Promise.resolve([]);
	return manager.execute<ServiceLocation[]>(PROJECT_SERVICES_SQL, [
		organizationId,
		[...projectIds],
	]);
}
