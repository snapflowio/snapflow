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
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { AbuseCaseStatus } from '../../abuse/enums/abuse-case-status.enum';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import type { ServiceMaintenance } from '../../service/entities/service-maintenance.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { EDGE_CONTROL_LIMITS } from '../constants/edge.constants';
import { ACTIVE_BACKEND_STATES } from '../constants/exposure.constants';
import type { EdgeMaintenancePageDto } from '../dto/edge-route-snapshot.dto';
import type { Edge } from '../entities/edge.entity';
import { ManagedHostnameKind } from '../enums/managed-hostname-kind.enum';
import { domainDnsHostnameSql } from './host-edge.query';

const routedDomainSql = (domain: string) =>
	`${domain}.enabled AND (${domain}."certificateType" = '${DomainCertificateType.PLATFORM}'
		OR ${domain}."ownershipVerifiedAt" IS NOT NULL)`;

const POINTS_AT_EDGE_SQL = `EXISTS (
		SELECT 1 FROM managed_hostname managed
		WHERE managed.hostname = ${domainDnsHostnameSql('d')}
			AND managed.kind = '${ManagedHostnameKind.DNS_RECORD}'
			AND managed."targetHost" = ?
	)`;

const EDGE_MAINTENANCE_PAGES_SQL = `WITH maintained AS (
		SELECT m."serviceId"
		FROM service_maintenance m
		JOIN organization o ON o.id = m."organizationId"
		WHERE m.enabled
			AND NOT (o.suspended AND (o."suspendedUntil" IS NULL OR o."suspendedUntil" > now()))
			AND NOT EXISTS (
				SELECT 1 FROM abuse_case a
				WHERE a."ownerKind" = '${WorkloadOwnerKind.SERVICE}'
					AND a."ownerId" = m."serviceId"::text
					AND a.status <> '${AbuseCaseStatus.RESOLVED}'
					AND a."previewDisabledAt" IS NOT NULL
			)
	), answered AS (
		SELECT d."organizationId", d."serviceId", false AS stopped, d.host, d.path
		FROM maintained
		JOIN domain d ON d."serviceId" = maintained."serviceId"
		WHERE ${routedDomainSql('d')} AND ${POINTS_AT_EDGE_SQL}
		UNION ALL
		SELECT d."organizationId", d."serviceId", true, d.host, d.path
		FROM domain d
		JOIN service s ON s.id = d."serviceId"
		WHERE d.path <> '/'
			AND ${routedDomainSql('d')} AND ${POINTS_AT_EDGE_SQL}
			AND NOT EXISTS (
				SELECT 1 FROM maintained WHERE maintained."serviceId" = d."serviceId"
			)
			AND (s."runtimeState" = '${ServiceRuntimeState.STOPPED}' OR NOT EXISTS (
				SELECT 1 FROM exposure e
				JOIN exposure_backend b ON b."exposureId" = e.id
				WHERE e."domainId" = d.id
					AND b.state IN (${sqlValueList(ACTIVE_BACKEND_STATES)})
					AND b."leaseExpiresAt" > now()
			))
			AND EXISTS (
				SELECT 1 FROM domain parent
				WHERE parent.host = d.host
					AND parent."serviceId" IS DISTINCT FROM d."serviceId"
					AND ${routedDomainSql('parent')}
					AND (parent.path = '/' OR starts_with(d.path, parent.path || '/'))
			)
	), ranked AS (
		SELECT answered.*,
			octet_length(host) + octet_length(path) AS bytes,
			row_number() OVER (
				PARTITION BY "organizationId" ORDER BY stopped, "serviceId", host, path
			) AS position
		FROM answered
	), allowed AS (
		SELECT ranked.*,
			sum(bytes) OVER (
				PARTITION BY "organizationId" ORDER BY position
			) AS "organizationBytes",
			row_number() OVER (ORDER BY position, "organizationId") AS rank,
			sum(bytes) OVER (ORDER BY position, "organizationId") AS "totalBytes"
		FROM ranked
		WHERE position <= ?
	), page AS (
		SELECT "serviceId", stopped,
			json_agg(
				json_build_object('hostname', host, 'path', path) ORDER BY host, path
			) AS routes
		FROM allowed
		WHERE "organizationBytes" <= ? AND rank <= ? AND "totalBytes" <= ?
		GROUP BY "serviceId", stopped
	)
	SELECT page."serviceId", page.stopped,
		CASE WHEN NOT page.stopped AND m.html IS NOT NULL
			THEN encode(sha256(convert_to(m.html, 'UTF8')), 'hex')
		END AS "htmlDigest",
		page.routes
	FROM page
	LEFT JOIN service_maintenance m ON m."serviceId" = page."serviceId"
	ORDER BY page."serviceId"`;

const MAINTENANCE_HTML_SQL = `SELECT html
	FROM service_maintenance
	WHERE "serviceId" = ? AND enabled`;

export function edgeMaintenancePages(
	manager: EntityManager,
	{ publicHost }: Pick<Edge, 'publicHost'>
): Promise<EdgeMaintenancePageDto[]> {
	return manager.execute<EdgeMaintenancePageDto[]>(EDGE_MAINTENANCE_PAGES_SQL, [
		publicHost,
		publicHost,
		EDGE_CONTROL_LIMITS.maximumMaintenanceRoutesPerOrganization,
		EDGE_CONTROL_LIMITS.maximumMaintenanceBytesPerOrganization,
		EDGE_CONTROL_LIMITS.maximumMaintenanceRoutesPerSnapshot,
		EDGE_CONTROL_LIMITS.maximumMaintenanceBytesPerSnapshot,
	]);
}

export async function maintenanceHtml(
	manager: EntityManager,
	serviceId: string
): Promise<ServiceMaintenance['html']> {
	const [maintenance] = await manager.execute<
		Pick<ServiceMaintenance, 'html'>[]
	>(MAINTENANCE_HTML_SQL, [serviceId]);
	return maintenance?.html ?? null;
}
