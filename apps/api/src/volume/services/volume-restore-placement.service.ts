/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { Environment } from '../../environment/entities/environment.entity';
import { serviceMachine } from '../../environment/queries/environment-machine.query';
import { placementOn } from '../../environment/utils/environment-placement.util';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import type {
	GetMachineParams,
	PlacementRequest,
} from '../../machine/types/machine-scheduling.types';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import { MachineSchedulingService } from '../../placement/services/machine-scheduling.service';
import { WorkloadPlacementResolverService } from '../../placement/services/workload-placement-resolver.service';
import { platformWorkloadPlacement } from '../../placement/utils/workload-placement.util';
import { Service } from '../../service/entities/service.entity';
import { rentedPlacement } from '../../service/utils/service-rental.util';
import { SERVICE_OWNER_KINDS } from '../../workload/constants/workload.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadErrorCode } from '../../workload/enums/workload-error-code.enum';
import type { Volume } from '../entities/volume.entity';
import { VolumeErrorCode } from '../enums/volume-error-code.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { grownSizeGiB } from '../utils/volume-size.util';

type RentedGpu = Pick<
	GetMachineParams,
	'gpu' | 'gpuType' | 'releasedWorkloadIds'
>;

const NO_GPU: RentedGpu = { gpu: 0, gpuType: null };

function anyMachine(): PlacementRequest {
	return { ...platformWorkloadPlacement(), allowContainerIsolation: true };
}

function roomFor(
	{ id, organizationId, sizeGiB }: Volume,
	placement: PlacementRequest,
	rentedGpu: RentedGpu = NO_GPU
): GetMachineParams {
	return {
		customerOrganizationId: organizationId,
		placement,
		cpuClass: CpuClass.DEDICATED,
		...rentedGpu,
		requiresVolumes: true,
		movedVolumeIds: [id],
		transientDiskGiB: sizeGiB,
	};
}

async function gpuOf(
	manager: EntityManager,
	{ id, gpu, gpuType }: Service
): Promise<RentedGpu> {
	if (gpu === 0) return NO_GPU;
	const running = await manager.find(
		Workload,
		{
			ownerKind: { $in: [...SERVICE_OWNER_KINDS] },
			ownerId: id,
			desiredState: { $ne: WorkloadDesiredState.DESTROYED },
		},
		{ fields: ['id'] }
	);
	return {
		gpu,
		gpuType,
		releasedWorkloadIds: running.map((workload) => workload.id),
	};
}

function noMachine(message: string): BadRequestException {
	return new BadRequestException(
		apiError(WorkloadErrorCode.NO_AVAILABLE_MACHINE, message)
	);
}

@Injectable()
export class VolumeRestorePlacementService {
	constructor(
		private readonly scheduling: MachineSchedulingService,
		private readonly resolver: WorkloadPlacementResolverService
	) {}

	async chooseMachine(manager: EntityManager, volume: Volume): Promise<string> {
		const service = await manager.findOne(Service, { dataVolumeId: volume.id });
		return service
			? this.besideService(manager, volume, service)
			: this.forDetached(manager, volume);
	}

	async assertRoomToGrow(
		volume: Volume,
		machineId: string,
		targetSizeGiB: number
	): Promise<void> {
		const {
			sizeGiB,
			activeAttachmentId,
			backupPausesWrites: copiesWholeDisk,
		} = volume;
		const addedGiB = Math.max(0, targetSizeGiB - grownSizeGiB(volume));
		const neededGiB = addedGiB + (copiesWholeDisk ? sizeGiB : 0);
		const fits = await this.scheduling.machineAccepts(machineId, {
			...roomFor(volume, anyMachine()),
			transientDiskGiB: neededGiB,
			releasedWorkloadIds: activeAttachmentId ? [activeAttachmentId] : [],
		});
		if (fits) return;
		throw new ConflictException(
			apiError(
				VolumeErrorCode.NO_ROOM_TO_GROW,
				`The machine that holds this volume must be online and have ${neededGiB} GiB of free disk to grow it to ${targetSizeGiB} GiB${copiesWholeDisk ? ', because the data is copied once while it grows' : ''}. Free up disk space, or move the data to another machine, then try again.`
			)
		);
	}

	private async besideService(
		manager: EntityManager,
		volume: Volume,
		service: Service
	): Promise<string> {
		const {
			id,
			organizationId,
			environmentId,
			deployTargetOverride,
			placementOverride,
		} = service;
		const environment = await manager.findOneOrFail(Environment, {
			id: environmentId,
		});
		const { request } = await this.resolver.resolvePlacement(
			organizationId,
			rentedPlacement(
				placementOn(
					await serviceMachine(manager, id),
					(deployTargetOverride && placementOverride) ?? environment.placement
				),
				service
			),
			undefined
		);
		const rentedGpu = await gpuOf(manager, service);
		const gpuNeed = rentedGpu.gpu > 0 ? ' and a free GPU for the service' : '';
		if (request.kind === PlacementKind.PINNED) {
			if (await this.accepts(volume, request.machineId, request, rentedGpu)) {
				return request.machineId;
			}
			throw noMachine(
				`The machine of this service cannot take its volume right now. Wait until the machine is online and has ${volume.sizeGiB} GiB of free disk${gpuNeed}, or select another machine, then restore the volume.`
			);
		}
		const machine = await this.scheduling.findBestMachine(
			roomFor(volume, request, rentedGpu),
			manager
		);
		if (machine) return machine.id;
		throw noMachine(
			`No machine that matches the placement of this service has ${volume.sizeGiB} GiB of free disk${gpuNeed} right now. Try again later or change the placement.`
		);
	}

	private async forDetached(
		manager: EntityManager,
		volume: Volume
	): Promise<string> {
		const { homeMachineId, sizeGiB } = volume;
		const anywhere = anyMachine();
		const machine = await this.scheduling.findBestMachine(
			{
				...roomFor(volume, anywhere),
				excludedMachineIds: homeMachineId ? [homeMachineId] : [],
			},
			manager
		);
		if (machine) return machine.id;
		if (
			homeMachineId &&
			(await this.accepts(volume, homeMachineId, anywhere))
		) {
			return homeMachineId;
		}
		throw noMachine(
			`No machine has ${sizeGiB} GiB of free disk for this volume right now. Try again later.`
		);
	}

	private accepts(
		volume: Volume,
		machineId: string,
		placement: PlacementRequest,
		rentedGpu: RentedGpu = NO_GPU
	): Promise<boolean> {
		const holdsDisk =
			volume.homeMachineId === machineId &&
			volume.state !== VolumeState.RESTORE_FAILED;
		return this.scheduling.machineAccepts(machineId, {
			...roomFor(volume, placement, rentedGpu),
			transientDiskGiB: holdsDisk ? 0 : volume.sizeGiB,
		});
	}
}
