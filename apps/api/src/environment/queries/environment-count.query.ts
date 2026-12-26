/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { projectEnvironments } from '../../organization/queries/project-location.query';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { countBy } from '../utils/count-by.util';

export async function environmentCountsByProject(
	manager: EntityManager,
	organizationId: string,
	projectIds: readonly string[],
	scope: ProjectScope
): Promise<ReadonlyMap<string, number>> {
	const environments = await projectEnvironments(
		manager,
		organizationId,
		projectIds
	);
	return countBy(
		environments.filter((environment) => scopeAllows(scope, environment)),
		({ projectId }) => projectId
	);
}
