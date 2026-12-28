/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type EntityClass,
	type FilterQuery,
	RequestContext,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { Destination } from '../../destination/entities/destination.entity';
import { DestinationService } from '../../destination/services/destination.service';
import { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineAdministrationService } from '../../machine/services/machine-administration.service';
import { Project } from '../../project/entities/project.entity';
import { ProjectService } from '../../project/services/project.service';
import { Registry } from '../../registry/entities/registry.entity';
import { RegistryService } from '../../registry/services/registry.service';
import { Secret } from '../../secrets/entities/secret.entity';
import { SecretResourceService } from '../../secrets/services/secret-resource.service';
import { Service } from '../../service/entities/service.entity';
import { ServiceDeletionService } from '../../service/services/actions/service-deletion.service';
import { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import { SnapshotService } from '../../snapshot/services/snapshot.service';
import { SshKey } from '../../ssh-key/entities/ssh-key.entity';
import { SshKeyService } from '../../ssh-key/services/ssh-key.service';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { VolumeProvisioningService } from '../../volume/services/volume-provisioning.service';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadLifecycleService } from '../../workload/services/lifecycle/workload-lifecycle.service';
import {
	ABANDON_DESTINATION_FILE_DELETION,
	ORGANIZATION_TEARDOWN,
	TEARDOWN_SERVICE_DELETION,
} from '../constants/account-closure.constants';

function notRemovableYet(error: unknown): error is HttpException {
	return (
		error instanceof HttpException &&
		error.getStatus() < HttpStatus.INTERNAL_SERVER_ERROR
	);
}

@Injectable()
export class OrganizationTeardownService {
	private readonly logger = new Logger(OrganizationTeardownService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceDeletionService,
		private readonly workloads: WorkloadLifecycleService,
		private readonly projects: ProjectService,
		private readonly volumes: VolumeProvisioningService,
		private readonly snapshots: SnapshotService,
		private readonly machines: MachineAdministrationService,
		private readonly registries: RegistryService,
		private readonly secrets: SecretResourceService,
		private readonly destinations: DestinationService,
		private readonly gitProviders: GitProviderService,
		private readonly sshKeys: SshKeyService
	) {}

	async tearDown(organizationId: string): Promise<void> {
		const steps: readonly (() => Promise<Error[]>)[] = [
			() =>
				this.removeEach(Service, { organizationId }, ({ id }) =>
					this.services.remove(organizationId, id, TEARDOWN_SERVICE_DELETION)
				),
			() =>
				this.removeEach(
					Workload,
					{
						organizationId,
						desiredState: { $ne: WorkloadDesiredState.DESTROYED },
					},
					(workload) => this.workloads.destroy(workload)
				),
			() =>
				this.removeEach(Project, { organizationId }, ({ id }) =>
					this.projects.remove(organizationId, id)
				),
			() =>
				this.removeEach(
					Volume,
					{
						organizationId,
						state: { $nin: [VolumeState.DELETING, VolumeState.DELETED] },
					},
					({ id }) => this.volumes.delete(id)
				),
			() =>
				this.removeEach(
					Snapshot,
					{
						organizationId,
						general: false,
						state: { $ne: SnapshotState.REMOVING },
					},
					({ id }) => this.snapshots.removeSnapshot(id)
				),
			() =>
				this.removeEach(
					Machine,
					{
						organizationId,
						state: { $ne: MachineState.DECOMMISSIONED },
						withdrawnAt: null,
					},
					({ id }) => this.machines.withdraw(id)
				),
			() =>
				this.removeEach(Registry, { organizationId }, ({ id }) =>
					this.registries.remove(id)
				),
			() =>
				this.removeEach(Secret, { organizationId }, ({ id, resourceVersion }) =>
					this.secrets.delete(organizationId, id, resourceVersion)
				),
			() =>
				this.removeEach(Destination, { organizationId }, ({ id }) =>
					this.destinations.remove(
						organizationId,
						id,
						ABANDON_DESTINATION_FILE_DELETION
					)
				),
			() =>
				this.removeEach(GitProvider, { organizationId }, ({ id }) =>
					this.gitProviders.removeFromOrganization(organizationId, id)
				),
			() =>
				this.removeEach(SshKey, { organizationId }, ({ id }) =>
					this.sshKeys.remove(organizationId, id)
				),
		];
		const failures: Error[] = [];
		for (const step of steps) failures.push(...(await step()));
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Tearing down organization ${organizationId} failed for ${failures.length} resources`
			);
		}
	}

	private async removeEach<Entity extends { id: string }>(
		entity: EntityClass<Entity>,
		where: FilterQuery<Entity>,
		remove: (row: Entity) => Promise<unknown>
	): Promise<Error[]> {
		const rows = await this.entityManager
			.fork()
			.find(entity, where, { limit: ORGANIZATION_TEARDOWN.BATCH_SIZE });
		const failures: Error[] = [];
		for (const row of rows) {
			try {
				await RequestContext.create(this.entityManager, () => remove(row));
			} catch (error) {
				if (notRemovableYet(error)) {
					this.logger.log(
						`${entity.name} ${row.id} cannot be removed yet: ${error.message}`
					);
					continue;
				}
				failures.push(
					new Error(
						`Removing ${entity.name} ${row.id} failed: ${errorMessage(error)}`,
						{ cause: error }
					)
				);
			}
		}
		return failures;
	}
}
