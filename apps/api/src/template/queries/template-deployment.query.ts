/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { TemplateDeployment } from '../entities/template-deployment.entity';

export type TemplateDeploymentUpdate = Partial<
	Pick<
		TemplateDeployment,
		| 'phase'
		| 'operation'
		| 'errorCode'
		| 'errorReason'
		| 'externalProbeAt'
		| 'externalProbeOk'
	>
>;

export async function updateTemplateDeployment(
	manager: EntityManager,
	deployment: Pick<TemplateDeployment, 'id' | 'phase' | 'updatedAt'>,
	update: TemplateDeploymentUpdate
): Promise<boolean> {
	const now = new Date();
	const changesPhase =
		update.phase !== undefined && update.phase !== deployment.phase;
	const updated = await manager.nativeUpdate(
		TemplateDeployment,
		{ id: deployment.id, updatedAt: deployment.updatedAt },
		{
			...update,
			...(changesPhase && { phaseChangedAt: now }),
			updatedAt: now,
		}
	);
	return updated > 0;
}

const DEPLOYMENT_IDS_AFTER_SQL = `
select "id" from "template_deployment"
where ?::uuid is null or "id" > ?::uuid
order by "id" asc
limit ?`;

const DEPLOYMENT_ID_OF_SANDBOX_SQL = `
select "id" from "template_deployment" where "sandboxId" = ?`;

export async function findTemplateDeploymentIdsAfter(
	manager: EntityManager,
	cursor: string | null,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		DEPLOYMENT_IDS_AFTER_SQL,
		[cursor, cursor, limit]
	);
	return rows.map(({ id }) => id);
}

export async function findTemplateDeploymentIdOfSandbox(
	manager: EntityManager,
	sandboxId: string
): Promise<string | undefined> {
	const rows = await manager.execute<{ id: string }[]>(
		DEPLOYMENT_ID_OF_SANDBOX_SQL,
		[sandboxId]
	);
	return rows[0]?.id;
}
