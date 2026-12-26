/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Organization } from '../../../organization/entities/organization.entity';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';

interface ObservedSource {
	readonly table: string;
	readonly key: string;
	readonly reference: string;
	readonly organization: string | null;
	readonly version: string;
	readonly where?: string;
}

const OBSERVED_SOURCES = {
	[SanctionsSubjectKind.USER]: {
		table: '"user"',
		key: 'source.id',
		reference: 'source.id::text',
		organization: null,
		version: 'source."updatedAt"',
	},
	[SanctionsSubjectKind.BILLING_PROFILE]: {
		table: 'billing_profile',
		key: 'source."organizationId"',
		reference: 'source."organizationId"::text',
		organization: 'source."organizationId"',
		version: 'source."updatedAt"',
	},
	[SanctionsSubjectKind.HOST_PROFILE]: {
		table: 'host_profile',
		key: 'source."organizationId"',
		reference: 'source."organizationId"::text',
		organization: 'source."organizationId"',
		version: 'source."updatedAt"',
	},
	[SanctionsSubjectKind.TEAM_SAFE]: {
		table: 'team_wallet',
		key: 'source.id',
		reference: 'lower(source."safeAddress")',
		organization: 'source."organizationId"',
		version: 'source."createdAt"',
		where: 'source."organizationId" IS NOT NULL',
	},
} as const satisfies Partial<Record<SanctionsSubjectKind, ObservedSource>>;

export type ObservedSourceKind = keyof typeof OBSERVED_SOURCES;

export const OBSERVED_SOURCE_KINDS = Object.keys(
	OBSERVED_SOURCES
) as ObservedSourceKind[];

export async function deletedOrganizationIds(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Set<string>> {
	if (organizationIds.length === 0) return new Set();
	const deleted = await manager.find(
		Organization,
		{ id: { $in: [...new Set(organizationIds)] }, deletedAt: { $ne: null } },
		{ fields: ['id'], disableIdentityMap: true }
	);
	return new Set(deleted.map(({ id }) => id));
}

export async function unobservedSourceKeys(
	manager: EntityManager,
	kind: ObservedSourceKind,
	after: string | null,
	limit: number
): Promise<string[]> {
	const source: ObservedSource = OBSERVED_SOURCES[kind];
	const organization = source.organization
		? `subject."organizationId" = ${source.organization}`
		: 'subject."organizationId" IS NULL';
	const open = source.organization
		? `AND NOT EXISTS (
		     SELECT 1 FROM organization closed
		     WHERE closed.id = ${source.organization}
		       AND closed."deletedAt" IS NOT NULL)`
		: '';
	const rows = await manager.execute<{ key: string }[]>(
		`SELECT ${source.key} AS key
		 FROM ${source.table} source
		 LEFT JOIN sanctions_subject subject
		   ON subject.kind = ?
		  AND subject.reference = ${source.reference}
		  AND ${organization}
		 WHERE (subject.id IS NULL
		     OR subject."dataVersionAt" IS NULL
		     OR subject."dataVersionAt" < date_trunc('milliseconds', ${source.version}))
		   AND (?::uuid IS NULL OR ${source.key} > ?::uuid)
		   ${source.where ? `AND ${source.where}` : ''}
		   ${open}
		 ORDER BY ${source.key}
		 LIMIT ?`,
		[kind, after, after, limit]
	);
	return rows.map(({ key }) => key);
}
