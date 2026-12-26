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
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { ACTIVE_BACKEND_STATES } from '../constants/exposure.constants';
import type { ManagedHostname } from '../entities/managed-hostname.entity';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { ManagedHostnameKind } from '../enums/managed-hostname-kind.enum';

export type HostnameClaim = Pick<
	ManagedHostname,
	'hostname' | 'organizationId'
>;

export type UnusedManagedHostname = HostnameClaim &
	Pick<ManagedHostname, 'id' | 'kind' | 'attempt'>;

const RECORD_CUSTOM_HOSTNAME_SQL = `INSERT INTO managed_hostname
		(kind, hostname, "organizationId")
	VALUES ('${ManagedHostnameKind.CUSTOM_HOSTNAME}', ?, ?)
	ON CONFLICT (hostname, "organizationId")
		WHERE kind = '${ManagedHostnameKind.CUSTOM_HOSTNAME}'
	DO UPDATE SET attempt = 0, "retryAt" = NULL`;

const RECORD_DNS_HOSTNAME_SQL = `INSERT INTO managed_hostname
		(kind, hostname, "organizationId")
	VALUES ('${ManagedHostnameKind.DNS_RECORD}', ?, ?)
	ON CONFLICT (hostname) WHERE kind = '${ManagedHostnameKind.DNS_RECORD}'
	DO UPDATE SET "organizationId" = EXCLUDED."organizationId",
		"retryAt" = CASE WHEN managed_hostname."targetHost" IS NOT NULL
			THEN managed_hostname."retryAt" END`;

const RETAINED_EXPOSURE_STATES = [
	EXPOSURE_DESIRED_STATE.ACTIVE,
	EXPOSURE_DESIRED_STATE.DISABLED,
] as const;

const UNUSED_SQL = `(
		(managed.kind = '${ManagedHostnameKind.CUSTOM_HOSTNAME}' AND NOT EXISTS (
			SELECT 1 FROM domain d
			WHERE d.host = managed.hostname
				AND d."organizationId" = managed."organizationId"
				AND d."certificateType" = '${DomainCertificateType.CUSTOM_HOSTNAME}'
				AND d."ownershipVerifiedAt" IS NOT NULL
		))
		OR (managed.kind = '${ManagedHostnameKind.DNS_RECORD}' AND NOT EXISTS (
			SELECT 1 FROM domain d
			WHERE d.host = managed.hostname
				AND d.enabled
				AND d."certificateType" = '${DomainCertificateType.PLATFORM}'
		) AND NOT EXISTS (
			SELECT 1 FROM domain d
			WHERE d."originHostname" = managed.hostname
				AND d.enabled
				AND d."ownershipVerifiedAt" IS NOT NULL
		) AND NOT EXISTS (
			SELECT 1 FROM exposure
			WHERE exposure."dnsHostname" = managed.hostname
				AND (exposure."desiredState" IN (${sqlValueList(RETAINED_EXPOSURE_STATES)})
					OR EXISTS (
						SELECT 1 FROM exposure_backend backend
						WHERE backend."exposureId" = exposure.id
							AND backend.state IN (${sqlValueList(ACTIVE_BACKEND_STATES)})
					))
		))
	)`;

const UNUSED_MANAGED_HOSTNAMES_SQL = `SELECT managed.id, managed.kind,
		managed.hostname, managed."organizationId", managed.attempt
	FROM managed_hostname managed
	WHERE (managed."retryAt" IS NULL OR managed."retryAt" <= ?)
		AND ${UNUSED_SQL}
	ORDER BY managed."retryAt" ASC NULLS FIRST, managed.id ASC
	LIMIT ?`;

const MANAGED_HOSTNAME_UNUSED_SQL = `SELECT 1
	FROM managed_hostname managed
	WHERE managed.id = ? AND ${UNUSED_SQL}`;

export async function recordCustomHostname(
	manager: EntityManager,
	{ hostname, organizationId }: HostnameClaim
): Promise<void> {
	await manager.execute(RECORD_CUSTOM_HOSTNAME_SQL, [hostname, organizationId]);
}

export async function recordDnsHostname(
	manager: EntityManager,
	{ hostname, organizationId }: HostnameClaim
): Promise<void> {
	await manager.execute(RECORD_DNS_HOSTNAME_SQL, [hostname, organizationId]);
}

export function unusedManagedHostnames(
	manager: EntityManager,
	now: Date,
	limit: number
): Promise<UnusedManagedHostname[]> {
	return manager.execute<UnusedManagedHostname[]>(
		UNUSED_MANAGED_HOSTNAMES_SQL,
		[now, limit]
	);
}

export async function isManagedHostnameUnused(
	manager: EntityManager,
	id: string
): Promise<boolean> {
	const rows = await manager.execute(MANAGED_HOSTNAME_UNUSED_SQL, [id]);
	return rows.length > 0;
}
