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
import { environmentMachineSql } from '../../environment/queries/environment-machine.query';
import type { MemberAccess } from '../entities/member-access.entity';

export interface EnvironmentTarget {
	id: string;
	name: string;
	project: { id: string; name: string };
	machineId: string | null;
}

interface GrantedEnvironmentTarget extends EnvironmentTarget {
	grant: Pick<
		MemberAccess,
		'projectId' | 'environmentIds' | 'serviceIds'
	> | null;
}

const ENVIRONMENT_TARGET_SQL = `SELECT environment.id, environment.name,
		json_build_object('id', project.id, 'name', project.name) AS project,
		${environmentMachineSql('environment')} AS "machineId",
		CASE WHEN access.id IS NOT NULL THEN json_build_object(
			'projectId', access."projectId",
			'environmentIds', access."environmentIds",
			'serviceIds', access."serviceIds"
		) END AS "grant"
	FROM environment
	JOIN project ON project.id = environment."projectId"
	LEFT JOIN member_access access ON access."projectId" = project.id AND access."memberId" = ?
	WHERE environment.id = ? AND environment."organizationId" = ?`;

export async function environmentTarget(
	manager: EntityManager,
	{
		organizationId,
		memberId,
		environmentId,
	}: { organizationId: string; memberId: string; environmentId: string }
): Promise<GrantedEnvironmentTarget | null> {
	if (!isValidUuid(environmentId)) return null;
	const [target] = await manager.execute<GrantedEnvironmentTarget[]>(
		ENVIRONMENT_TARGET_SQL,
		[memberId, environmentId, organizationId]
	);
	return target ?? null;
}
