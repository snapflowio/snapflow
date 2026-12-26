/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { projectServices } from '../../organization/queries/project-location.query';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { Service } from '../../service/entities/service.entity';
import { countBy } from '../utils/count-by.util';
import {
	environmentSandboxCounts,
	totalSandboxes,
} from './environment-sandbox.query';

export async function environmentsHaveServices(
	manager: EntityManager,
	environmentIds: readonly string[]
): Promise<boolean> {
	if (environmentIds.length === 0) return false;
	const service = await manager.findOne(
		Service,
		{ environmentId: { $in: [...environmentIds] } },
		{ fields: ['id'] }
	);
	return service !== null;
}

export interface ResourceCounts {
	serviceCount: number;
	sandboxCount: number;
}

export interface ScopedResourceCounts {
	ofProject: (projectId: string) => ResourceCounts;
	ofEnvironment: (environmentId: string) => ResourceCounts;
}

export async function resourceCounts(
	manager: EntityManager,
	organizationId: string,
	projectIds: readonly string[],
	scope: ProjectScope
): Promise<ScopedResourceCounts> {
	const [allServices, sandboxes] = await Promise.all([
		projectServices(manager, organizationId, projectIds),
		environmentSandboxCounts(manager, organizationId, projectIds, scope),
	]);
	const services = allServices.filter((service) => scopeAllows(scope, service));
	const servicesByProject = countBy(services, ({ projectId }) => projectId);
	const servicesByEnvironment = countBy(
		services,
		({ environmentId }) => environmentId
	);
	return {
		ofProject: (id) => ({
			serviceCount: servicesByProject.get(id) ?? 0,
			sandboxCount: totalSandboxes(
				sandboxes.filter(({ projectId }) => projectId === id)
			),
		}),
		ofEnvironment: (id) => ({
			serviceCount: servicesByEnvironment.get(id) ?? 0,
			sandboxCount: totalSandboxes(
				sandboxes.filter(({ environmentId }) => environmentId === id)
			),
		}),
	};
}
