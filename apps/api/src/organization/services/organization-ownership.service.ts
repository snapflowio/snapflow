/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	ORGANIZATION_ROLE,
	ORGANIZATION_ROLE_SEPARATOR,
} from '@snapflow/organization-access';
import { Destination } from '../../destination/entities/destination.entity';
import { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { Exposure } from '../../networking/entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../networking/enums/exposure-desired-state.enum';
import { Project } from '../../project/entities/project.entity';
import { Registry } from '../../registry/entities/registry.entity';
import { Secret } from '../../secrets/entities/secret.entity';
import { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { SshKey } from '../../ssh-key/entities/ssh-key.entity';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	LIVE_ORGANIZATION_RESOURCE,
	type LiveOrganizationResource,
} from '../constants/live-organization-resource.constants';
import type { Organization } from '../entities/organization.entity';

type SoleOwnedOrganization = Pick<Organization, 'id' | 'name' | 'personal'>;

interface LiveResourceCounter {
	resource: LiveOrganizationResource;
	count: (manager: EntityManager, organizationId: string) => Promise<number>;
}

const LIVE_RESOURCE_COUNTERS: readonly LiveResourceCounter[] = [
	{
		resource: LIVE_ORGANIZATION_RESOURCE.PROJECTS,
		count: (manager, organizationId) =>
			manager.count(Project, { organizationId }),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.SANDBOXES,
		count: (manager, organizationId) =>
			manager.count(Workload, {
				organizationId,
				ownerKind: WorkloadOwnerKind.SANDBOX,
				state: { $ne: WorkloadState.DESTROYED },
			}),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.WORKLOADS,
		count: (manager, organizationId) =>
			manager.count(Workload, {
				organizationId,
				ownerKind: { $ne: WorkloadOwnerKind.SANDBOX },
				state: { $ne: WorkloadState.DESTROYED },
			}),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.SNAPSHOTS,
		count: (manager, organizationId) =>
			manager.count(Snapshot, { organizationId }),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.VOLUMES,
		count: (manager, organizationId) =>
			manager.count(Volume, {
				organizationId,
				state: { $ne: VolumeState.DELETED },
			}),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.MACHINES,
		count: (manager, organizationId) =>
			manager.count(Machine, {
				organizationId,
				state: { $ne: MachineState.DECOMMISSIONED },
			}),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.REGISTRIES,
		count: (manager, organizationId) =>
			manager.count(Registry, { organizationId }),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.SECRETS,
		count: (manager, organizationId) =>
			manager.count(Secret, { organizationId }),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.EXPOSURES,
		count: (manager, organizationId) =>
			manager.count(Exposure, {
				organizationId,
				desiredState: { $ne: EXPOSURE_DESIRED_STATE.DELETED },
			}),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.DESTINATIONS,
		count: (manager, organizationId) =>
			manager.count(Destination, { organizationId }),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.GIT_PROVIDERS,
		count: (manager, organizationId) =>
			manager.count(GitProvider, { organizationId }),
	},
	{
		resource: LIVE_ORGANIZATION_RESOURCE.SSH_KEYS,
		count: (manager, organizationId) =>
			manager.count(SshKey, { organizationId }),
	},
];

const SOLE_OWNED_ORGANIZATIONS_SQL = `SELECT organization.id, organization.name, organization.personal
	 FROM organization
	 JOIN member AS membership
	   ON membership."organizationId" = organization.id
	  AND membership."userId" = ?
	  AND ? = ANY(string_to_array(membership.role, ?))
	 WHERE NOT EXISTS (
	   SELECT 1
	   FROM member AS co_owner
	   WHERE co_owner."organizationId" = organization.id
	     AND co_owner."userId" <> ?
	     AND ? = ANY(string_to_array(co_owner.role, ?))
	 )`;

@Injectable()
export class OrganizationOwnershipService {
	constructor(private readonly entityManager: EntityManager) {}

	async findLiveResources(
		organizationId: string,
		manager: EntityManager = this.entityManager.fork()
	): Promise<LiveOrganizationResource[]> {
		const counts = await Promise.all(
			LIVE_RESOURCE_COUNTERS.map(async ({ resource, count }) => ({
				resource,
				count: await count(manager, organizationId),
			}))
		);
		return counts
			.filter(({ count }) => count > 0)
			.map(({ resource }) => resource);
	}

	findSoleOwnedOrganizations(userId: string): Promise<SoleOwnedOrganization[]> {
		return this.entityManager
			.fork()
			.execute<SoleOwnedOrganization[]>(SOLE_OWNED_ORGANIZATIONS_SQL, [
				userId,
				ORGANIZATION_ROLE.OWNER,
				ORGANIZATION_ROLE_SEPARATOR,
				userId,
				ORGANIZATION_ROLE.OWNER,
				ORGANIZATION_ROLE_SEPARATOR,
			]);
	}
}
