/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { mapSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { Environment } from '../../../environment/entities/environment.entity';
import { machineAfterLeaving } from '../../../environment/queries/environment-machine.query';
import { preferredPlacement } from '../../../environment/utils/environment-placement.util';
import type { GetMachineParams } from '../../../machine/types/machine-scheduling.types';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { Sandbox } from '../../../sandbox/entities/sandbox.entity';
import { SettingsService } from '../../../settings/services/settings.service';
import { Volume } from '../../../volume/entities/volume.entity';
import { machinesKeepingCopies } from '../../../volume/queries/kept-volume-copy.query';
import { acceptedBackupLagSeconds } from '../../../volume/utils/backup-age.util';
import { grownSizeGiB } from '../../../volume/utils/volume-size.util';
import type { PlacementRequestDto } from '../../../workload/dto/placement.dto';
import type { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { wasDisplaced } from '../../../workload/utils/state/displaced-workload.util';
import { Service } from '../../entities/service.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import {
	isServiceStranded,
	type StrandingPolicy,
} from '../../queries/stranded-services.query';
import { serviceOwner } from '../../utils/service-owner.util';
import {
	type DataMove,
	movedVolume,
	ServiceDataVolumeService,
} from '../data/service-data-volume.service';
import { ServiceRolloutService } from '../rollout/service-rollout.service';
import { ServiceReplicaService } from '../runtime/service-replica.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import {
	type ServicePlacement,
	ServicePlacementService,
} from './service-placement.service';

export interface RelocationDestination {
	machineId: string | null;
}

interface GroupMember {
	replicas: readonly Workload[];
	volume: Volume | null;
	move: DataMove | null;
}

@Injectable()
export class ServiceRelocationPlanner {
	private readonly logger = new Logger(ServiceRelocationPlanner.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly workloads: ServiceWorkloadService,
		private readonly rollout: ServiceRolloutService,
		private readonly placements: ServicePlacementService,
		private readonly replicas: ServiceReplicaService,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly resolver: WorkloadPlacementResolverService,
		private readonly scheduling: MachineSchedulingService
	) {}

	async policy(): Promise<StrandingPolicy> {
		const { drainingForce } = await this.settings.get();
		return {
			leavesWhenDraining: drainingForce,
			acceptedBackupLagSeconds: acceptedBackupLagSeconds(
				this.config.getOrThrow('volumeBackup.intervalSeconds')
			),
		};
	}

	async isStillNeeded({ id }: Service): Promise<boolean> {
		if ((await this.workloads.live(id)).length === 0) return true;
		return isServiceStranded(
			this.entityManager.fork(),
			await this.policy(),
			id
		);
	}

	async canMove(
		service: Service,
		leavingServiceIds: readonly string[]
	): Promise<boolean> {
		return this.canMoveTo(
			service,
			await machineAfterLeaving(
				this.entityManager.fork(),
				service.id,
				leavingServiceIds
			)
		);
	}

	async destinationOfDisplaced(
		service: Service
	): Promise<RelocationDestination | null> {
		if (await this.canMove(service, [service.id])) return { machineId: null };
		const machineId = await this.machineForGroup(service);
		return machineId && (await this.canMoveTo(service, machineId))
			? { machineId }
			: null;
	}

	private async canMoveTo(
		service: Service,
		machineId: string | null
	): Promise<boolean> {
		try {
			await this.assertMovable(
				service,
				await this.placements.toward(service, machineId)
			);
			return true;
		} catch (error) {
			if (!(error instanceof HttpException)) throw error;
			this.logger.debug(
				`Service ${service.id} cannot move yet: ${errorMessage(error)}`
			);
			return false;
		}
	}

	private async assertMovable(
		service: Service,
		placement: ServicePlacement
	): Promise<void> {
		const version =
			(await this.workloads.restorable(
				await this.workloads.serving(service.id)
			)) ?? (await this.rollout.lastRelease(service));
		if (!version) throw SERVICE_ERRORS.notDeployed();
		const { pod, env, resources, registries } = version;
		const live = await this.workloads.live(service.id);
		const volume = await this.dataVolume(service);
		const move = await this.dataVolumes.planMove(
			volume,
			placement,
			live.some(wasDisplaced)
		);
		if (move) await this.dataVolumes.assertRecoverable(move, null);
		await this.replicas.assertReplaceable(
			service,
			volume ? 1 : version.replicas,
			{
				owner: serviceOwner(service.id),
				pod,
				env,
				resources,
				registries,
				placement,
				dataVolume: move ? null : volume,
				deploymentId: null,
			},
			live,
			{ dataMove: move }
		);
	}

	private async machineForGroup({
		environmentId,
		organizationId,
		deployTargetOverride,
	}: Service): Promise<string | null> {
		const manager = this.entityManager.fork();
		if (
			deployTargetOverride ||
			(await this.sandboxHoldsMachine(manager, environmentId))
		) {
			return null;
		}
		const environment = await manager.findOneOrFail(Environment, {
			id: environmentId,
		});
		const request = preferredPlacement(environment.placement);
		const { request: placement } = await this.resolver.resolvePlacement(
			organizationId,
			request,
			undefined
		);
		const members = await this.groupMembers(manager, environmentId, request);
		const volumes = members.flatMap(({ volume }) => (volume ? [volume] : []));
		const shared = {
			releasedWorkloadIds: members.flatMap(({ replicas }) =>
				replicas.map(({ id }) => id)
			),
			excludedMachineIds: await machinesKeepingCopies(
				manager,
				volumes.map(({ id }) => id)
			),
		};
		return this.scheduling.findMachineForAll(
			members.map(
				({ replicas, volume, move }): GetMachineParams => ({
					...workloadSchedulingParameters(replicas[0]),
					...shared,
					placement: {
						...placement,
						interruptible: replicas[0].placementInterruptible,
					},
					replicas: replicas.length,
					volumeIds: [],
					...(move && movedVolume(move)),
					requiresVolumes: volume !== null,
					transientDiskGiB: volume ? grownSizeGiB(volume) : 0,
				})
			)
		);
	}

	private async groupMembers(
		manager: EntityManager,
		environmentId: string,
		request: PlacementRequestDto
	): Promise<GroupMember[]> {
		const followers = await manager.find(Service, {
			environmentId,
			deployTargetOverride: null,
		});
		const members = await mapSequentially(
			followers,
			async (follower): Promise<GroupMember> => {
				const volume = await this.dataVolume(follower);
				return {
					replicas: await this.workloads.live(follower.id),
					volume,
					move: await this.dataVolumes.planMove(
						volume,
						{ machineId: null, request },
						true
					),
				};
			}
		);
		return members.filter(({ replicas }) => replicas.length > 0);
	}

	private async sandboxHoldsMachine(
		manager: EntityManager,
		environmentId: string
	): Promise<boolean> {
		const joined = await manager.count(Sandbox, {
			environmentId,
			joinEnvironmentNetwork: true,
			workload: {
				machineId: { $ne: null },
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
			},
		});
		return joined > 0;
	}

	private async dataVolume({ dataVolumeId }: Service): Promise<Volume | null> {
		return dataVolumeId
			? this.entityManager.fork().findOneOrFail(Volume, { id: dataVolumeId })
			: null;
	}
}
