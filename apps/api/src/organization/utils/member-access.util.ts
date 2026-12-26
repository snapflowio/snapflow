/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ReplaceMemberAccessDto } from '../dto/member-access.dto';
import type { MemberAccess } from '../entities/member-access.entity';
import { MEMBER_ACCESS_ERRORS } from '../exceptions/member-access.exception';
import type {
	EnvironmentLocation,
	ServiceLocation,
} from '../queries/project-location.query';

type ProjectAccessInput = ReplaceMemberAccessDto['projects'][number];

type ProjectAccessGrant = Pick<
	MemberAccess,
	'projectId' | 'environmentIds' | 'serviceIds'
>;

export interface ProjectResources {
	environmentProjects: ReadonlyMap<string, string>;
	services: ReadonlyMap<string, ServiceLocation>;
	existing(ids: readonly string[] | null): string[] | null;
}

function unique(ids: readonly string[]): string[] {
	return [...new Set(ids)];
}

export function projectResources(
	environments: readonly EnvironmentLocation[],
	services: readonly ServiceLocation[]
): ProjectResources {
	const environmentProjects = new Map(
		environments.map(({ environmentId, projectId }) => [
			environmentId,
			projectId,
		])
	);
	const serviceLocations = new Map(
		services.map((service) => [service.serviceId, service])
	);
	return {
		environmentProjects,
		services: serviceLocations,
		existing: (ids) =>
			ids === null
				? null
				: ids.filter(
						(id) => environmentProjects.has(id) || serviceLocations.has(id)
					),
	};
}

export function normalizeProjectAccess(
	{ projectId, environmentIds, serviceIds }: ProjectAccessInput,
	resources: ProjectResources
): ProjectAccessGrant {
	const environments = environmentIds && unique(environmentIds);
	const services = serviceIds && unique(serviceIds);
	if (
		environments?.some(
			(id) => resources.environmentProjects.get(id) !== projectId
		)
	) {
		throw MEMBER_ACCESS_ERRORS.environmentsNotInProject(projectId);
	}
	const serviceEnvironments = (services ?? []).map((id) => {
		const location = resources.services.get(id);
		if (location?.projectId !== projectId) {
			throw MEMBER_ACCESS_ERRORS.servicesNotInProject(projectId);
		}
		return location.environmentId;
	});
	return {
		projectId,
		environmentIds:
			environments && unique([...environments, ...serviceEnvironments]),
		serviceIds: services,
	};
}
