/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { TemplateGpu } from '@snapflow/schemas/template/schemas/template-resources.schema';
import type { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import { DEPLOYABLE_TEMPLATE_VERSIONS_CTE } from './template-version.query';

const PREWARM_CANDIDATES_SQL = `WITH ${DEPLOYABLE_TEMPLATE_VERSIONS_CTE},
	recent_deploys AS (
		SELECT "templateId", count(*)::int AS deploys
		FROM "template_deployment"
		WHERE "createdAt" >= now() - make_interval(days => ?)
		GROUP BY "templateId"
	)
	SELECT deployable."templateId", snapshot.ref, snapshot.cpu, snapshot.mem, snapshot.disk,
		snapshot.size, version.manifest -> 'resources' -> 'gpu' AS gpu,
		COALESCE(recent_deploys.deploys, 0) AS deploys
	FROM deployable
	JOIN "template_version" version
		ON version."templateId" = deployable."templateId" AND version."versionKey" = deployable."versionKey"
	JOIN "snapshot" snapshot ON snapshot.id = deployable."snapshotId"
	LEFT JOIN recent_deploys ON recent_deploys."templateId" = deployable."templateId"
	WHERE snapshot.ref IS NOT NULL
		AND deployable."templateId" NOT IN (SELECT jsonb_array_elements_text(?::jsonb))
	ORDER BY deploys DESC, deployable."templateId" ASC`;

export type TemplatePrewarmCandidate = Pick<Snapshot, 'cpu' | 'mem' | 'disk'> &
	Readonly<{
		templateId: string;
		ref: string;
		size: number | null;
		gpu: TemplateGpu;
		deploys: number;
	}>;

export function findTemplatePrewarmCandidates(
	manager: EntityManager,
	params: Readonly<{
		deployWindowDays: number;
		excludedTemplateIds: readonly string[];
	}>
): Promise<TemplatePrewarmCandidate[]> {
	return manager.execute<TemplatePrewarmCandidate[]>(PREWARM_CANDIDATES_SQL, [
		SnapshotState.ACTIVE,
		params.deployWindowDays,
		JSON.stringify(params.excludedTemplateIds),
	]);
}
