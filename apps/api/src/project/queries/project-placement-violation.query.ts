/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { placementPolicyGate } from '../../placement/queries/machine-candidate-gates.query';
import {
	workloadEnvironmentSql,
	workloadServiceSql,
} from '../../placement/queries/project-placement-policy.query';
import type { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { Project } from '../entities/project.entity';

export interface PlacementViolationRow {
	workloadId: string;
	name: string;
	ownerKind: WorkloadOwnerKind;
	ownerId: string;
	machineId: string;
	country: string | null;
	environmentId: string;
	serviceId: string | null;
}

export function placementViolations(
	manager: EntityManager,
	project: Pick<Project, 'id' | 'organizationId' | 'placementPolicy'>
): Promise<PlacementViolationRow[]> {
	const policy = placementPolicyGate({
		placementPolicy: project.placementPolicy,
	});
	if (policy.sql.length === 0) return Promise.resolve([]);
	return manager.execute<PlacementViolationRow[]>(
		`SELECT violation.* FROM (
				SELECT workload.id AS "workloadId", workload.name, workload."ownerKind",
					workload."ownerId", machine.id AS "machineId", machine.country,
					${workloadEnvironmentSql('workload')} AS "environmentId",
					${workloadServiceSql('workload')} AS "serviceId"
				FROM workload
				JOIN workload_placement placement ON placement."workloadId" = workload.id
					AND placement."releasedAt" IS NULL
				JOIN machine ON machine.id = placement."machineId"
				WHERE workload."organizationId" = ?
					AND NOT COALESCE((${policy.sql}), false)
			) violation
			WHERE violation."environmentId" IN (
				SELECT environment.id FROM environment WHERE environment."projectId" = ?
			)
			ORDER BY violation.name, violation."workloadId"`,
		[project.organizationId, ...policy.bindings, project.id]
	);
}
