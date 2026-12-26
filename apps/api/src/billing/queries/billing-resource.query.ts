/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import type {
	BillingResourceDto,
	BillingResourceUsageDto,
} from '../dto/billing-resource.dto';
import { BillingResourceKind } from '../enums/billing-resource-kind.enum';

export const LINE_ATTRIBUTION_SQL = `(
		SELECT "usagePeriodId" AS "sourceId", "serviceId", "environmentId", "projectId",
			"sandboxId", NULL::uuid AS "volumeId"
		FROM workload_billable_usage
		UNION ALL
		SELECT id, "serviceId", "environmentId", "projectId", NULL::uuid, "volumeId"
		FROM volume_usage_period
	)`;

const ATTRIBUTION_COLUMN = {
	[BillingResourceKind.SERVICE]: 'usage."serviceId"',
	[BillingResourceKind.SANDBOX]: 'usage."sandboxId"',
	[BillingResourceKind.VOLUME]: 'usage."volumeId"',
} as const;

type AttributedKind = keyof typeof ATTRIBUTION_COLUMN;

const STATEMENT_PRECEDENCE = [
	BillingResourceKind.SERVICE,
	BillingResourceKind.SANDBOX,
	BillingResourceKind.VOLUME,
] as const;

const LINE_PRECEDENCE = [
	BillingResourceKind.VOLUME,
	BillingResourceKind.SERVICE,
	BillingResourceKind.SANDBOX,
] as const;

function resourceColumns(precedence: readonly AttributedKind[]): string {
	const kinds = precedence.map(
		(kind) => `WHEN ${ATTRIBUTION_COLUMN[kind]} IS NOT NULL THEN '${kind}'`
	);
	const ids = precedence.map((kind) => `${ATTRIBUTION_COLUMN[kind]}::text`);
	return `CASE ${kinds.join(' ')} ELSE '${BillingResourceKind.OTHER}' END AS kind,
		COALESCE(${ids.join(', ')}) AS id,
		usage."projectId"`;
}

const NAMED_RESOURCE_COLUMNS = `resource.kind, resource.id,
	COALESCE(service.name, workload.name, volume.name) AS name,
	project.id AS "projectId", project.name AS "projectName"`;

const RESOURCE_NAMES_SQL = `LEFT JOIN service
		ON resource.kind = '${BillingResourceKind.SERVICE}' AND service.id::text = resource.id
	LEFT JOIN workload
		ON resource.kind = '${BillingResourceKind.SANDBOX}' AND workload.id = resource.id
		AND workload."desiredState" <> '${WorkloadDesiredState.DESTROYED}'
	LEFT JOIN volume
		ON resource.kind = '${BillingResourceKind.VOLUME}' AND volume.id::text = resource.id
	LEFT JOIN project ON project.id = resource."projectId"`;

const RESOURCE_USAGE_SQL = `, resource AS (
		SELECT ${resourceColumns(STATEMENT_PRECEDENCE)}, SUM(charge.amount) AS amount
		FROM charge
		JOIN billing_line_item line ON line.id = charge."lineId"
		LEFT JOIN ${LINE_ATTRIBUTION_SQL} usage ON usage."sourceId" = line."sourceId"
		GROUP BY 1, 2, 3
	)
	SELECT ${NAMED_RESOURCE_COLUMNS}, resource.amount::text AS "amountMicroUsd"
	FROM resource ${RESOURCE_NAMES_SQL}
	ORDER BY resource.amount DESC, resource.kind, resource.id`;

const LINE_RESOURCES_SQL = `WITH resource AS (
		SELECT usage."sourceId", ${resourceColumns(LINE_PRECEDENCE)}
		FROM ${LINE_ATTRIBUTION_SQL} usage
		WHERE usage."sourceId" = ANY(ARRAY[?]::uuid[])
	)
	SELECT resource."sourceId", ${NAMED_RESOURCE_COLUMNS}
	FROM resource ${RESOURCE_NAMES_SQL}`;

interface ResourceRow {
	kind: BillingResourceKind;
	id: string | null;
	name: string | null;
	projectId: string | null;
	projectName: string | null;
}

function toResource({
	kind,
	id,
	name,
	projectId,
	projectName,
}: ResourceRow): BillingResourceDto {
	return {
		kind,
		id,
		name,
		project:
			projectId !== null && projectName !== null
				? { id: projectId, name: projectName }
				: null,
	};
}

export async function resourceUsage(
	manager: EntityManager,
	charges: { sql: string; parameters: readonly unknown[] }
): Promise<BillingResourceUsageDto[]> {
	const rows = await manager.execute<
		(ResourceRow & { amountMicroUsd: string })[]
	>(`WITH charge AS MATERIALIZED (${charges.sql})${RESOURCE_USAGE_SQL}`, [
		...charges.parameters,
	]);
	return rows.map((row) => ({
		...toResource(row),
		amountMicroUsd: row.amountMicroUsd,
	}));
}

export async function lineResources(
	manager: EntityManager,
	sourceIds: readonly string[]
): Promise<Map<string, BillingResourceDto>> {
	if (sourceIds.length === 0) return new Map();
	const rows = await manager.execute<(ResourceRow & { sourceId: string })[]>(
		LINE_RESOURCES_SQL,
		[sourceIds]
	);
	return new Map(rows.map((row) => [row.sourceId, toResource(row)]));
}
