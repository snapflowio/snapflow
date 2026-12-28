/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../../common/values/micro-usd.value';
import type {
	BillingEnvironmentSandboxUsageDto,
	BillingEnvironmentUsageDto,
	BillingProjectUsageDto,
	BillingProjectUsageReportDto,
	BillingServiceUsageDto,
} from '../../dto/billing-project-usage.dto';
import type { ProjectUsageRow } from '../../queries/project-usage.query';

type Costed = Pick<ProjectUsageRow, 'totalMicroUsd'>;

function total(rows: readonly Costed[]): string {
	return MicroUsd.sum(
		rows.map(({ totalMicroUsd }) => MicroUsd.parse(totalMicroUsd))
	).toString();
}

function highestCostFirst(left: Costed, right: Costed): number {
	return MicroUsd.parse(right.totalMicroUsd).compare(
		MicroUsd.parse(left.totalMicroUsd)
	);
}

function groups(
	rows: readonly ProjectUsageRow[],
	key: 'projectId' | 'environmentId'
): ProjectUsageRow[][] {
	return [...Map.groupBy(rows, (row) => row[key]).values()];
}

function reference(id: string | null, name: string | null) {
	return id !== null && name !== null ? { id, name } : null;
}

function serviceUsage(row: ProjectUsageRow): BillingServiceUsageDto {
	const service = reference(row.serviceId, row.serviceName);
	return {
		service:
			service && row.kind
				? {
						...service,
						kind: row.kind,
						icon: row.icon,
						databaseEngine: row.databaseEngine,
					}
				: null,
		totalMicroUsd: row.totalMicroUsd,
	};
}

function sandboxUsage(row: ProjectUsageRow): BillingEnvironmentSandboxUsageDto {
	return {
		sandbox: reference(row.sandboxId, row.sandboxName),
		totalMicroUsd: row.totalMicroUsd,
	};
}

function environmentUsage(
	rows: readonly ProjectUsageRow[]
): BillingEnvironmentUsageDto {
	const [{ environmentId, environmentName }] = rows;
	return {
		environment: reference(environmentId, environmentName),
		totalMicroUsd: total(rows),
		services: rows
			.filter(({ forService }) => forService)
			.map(serviceUsage)
			.sort(highestCostFirst),
		sandboxes: rows
			.filter(({ forSandbox }) => forSandbox)
			.map(sandboxUsage)
			.sort(highestCostFirst),
	};
}

function projectUsage(
	rows: readonly ProjectUsageRow[]
): BillingProjectUsageDto {
	const [{ projectId, projectName }] = rows;
	return {
		project: reference(projectId, projectName),
		totalMicroUsd: total(rows),
		environments: groups(rows, 'environmentId')
			.map(environmentUsage)
			.sort(highestCostFirst),
	};
}

function inProject({
	forService,
	forSandbox,
	attributed,
}: ProjectUsageRow): boolean {
	return forService || (forSandbox && attributed);
}

export function projectUsageReport(
	rows: readonly ProjectUsageRow[]
): BillingProjectUsageReportDto {
	return {
		totalMicroUsd: total(rows),
		sandboxesMicroUsd: total(
			rows.filter((row) => row.forSandbox && !inProject(row))
		),
		otherMicroUsd: total(
			rows.filter(({ forService, forSandbox }) => !(forService || forSandbox))
		),
		projects: groups(rows.filter(inProject), 'projectId')
			.map(projectUsage)
			.sort(highestCostFirst),
	};
}
