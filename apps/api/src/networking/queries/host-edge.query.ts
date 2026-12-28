/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import type { Edge } from '../entities/edge.entity';
import { ManagedHostnameKind } from '../enums/managed-hostname-kind.enum';

export const domainDnsHostnameSql = (domain: string) =>
	`CASE WHEN ${domain}."certificateType" = '${DomainCertificateType.PLATFORM}'
		THEN ${domain}.host ELSE ${domain}."originHostname" END`;

const SERVICE_HOST_EDGES_SQL = `SELECT DISTINCT edge.id
	FROM domain d
	JOIN managed_hostname managed ON managed.hostname = ${domainDnsHostnameSql('d')}
		AND managed.kind = '${ManagedHostnameKind.DNS_RECORD}'
	JOIN network_edge edge ON edge."publicHost" = managed."targetHost"
	WHERE d."serviceId" = ?`;

const MAINTAINED_HOST_EDGES_SQL = `SELECT edge.id
	FROM managed_hostname managed
	JOIN network_edge edge ON edge."publicHost" = managed."targetHost"
	WHERE managed.id = ?
		AND EXISTS (
			SELECT 1 FROM domain d
			JOIN service_maintenance m ON m."serviceId" = d."serviceId" AND m.enabled
			WHERE d.host = managed.hostname OR d."originHostname" = managed.hostname
		)`;

async function edgeIds(
	manager: EntityManager,
	sql: string,
	subjectId: string
): Promise<string[]> {
	const rows = await manager.execute<Pick<Edge, 'id'>[]>(sql, [subjectId]);
	return rows.map(({ id }) => id);
}

export function serviceHostEdgeIds(
	manager: EntityManager,
	serviceId: string
): Promise<string[]> {
	return edgeIds(manager, SERVICE_HOST_EDGES_SQL, serviceId);
}

export function maintainedHostEdgeIds(
	manager: EntityManager,
	managedHostnameId: string
): Promise<string[]> {
	return edgeIds(manager, MAINTAINED_HOST_EDGES_SQL, managedHostnameId);
}
