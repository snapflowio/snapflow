/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { MINIMUM_EGRESS_BANDWIDTH_BPS } from '@snapflow/schemas/workload/constants/network.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { CpuClass } from '../../../machine/enums/cpu-class.enum';
import { admittedCpuClass } from '../../../machine/utils/cpu-class.util';
import type { EffectiveOrganizationLimits } from '../../../organization/types/organization-limits.types';
import {
	applyPlacement,
	type ResolvedPlacement,
} from '../../../placement/utils/workload-placement.util';
import { AutomaticPaymentsRequiredException } from '../../../settlement/exceptions/automatic-payments-required.exception';
import { AutomaticPaymentsService } from '../../../settlement/services/vouchers/automatic-payments.service';
import { VolumeErrorCode } from '../../../volume/enums/volume-error-code.enum';
import { VolumeService } from '../../../volume/services/volume.service';
import type { WorkloadVolumeDto } from '../../dto/workload-volume.dto';
import { Workload } from '../../entities/workload.entity';
import type { GuestCapability } from '../../enums/guest-capability.enum';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';
import {
	validateMountPaths,
	validateSubpaths,
} from '../../utils/runtime/volume-mount-path-validation.util';
import {
	assertCapabilityDisk,
	assertGpuCapabilities,
	normalizeWorkloadCapabilities,
} from '../../utils/runtime/workload-capabilities.util';
import {
	assertBlockAllWithoutAllowLists,
	assertOrganizationEgressBandwidth,
	networkSettingsUpdate,
} from '../../utils/runtime/workload-network-settings.util';

type AdmittedWorkloadShape = Pick<Workload, 'cpu' | 'mem' | 'disk' | 'gpu'>;

interface WorkloadNetworkRequest {
	networkBlockAll?: boolean;
	networkAllowList?: string;
	domainAllowList?: string;
	egressBandwidthBps?: number | null;
}

export type WorkloadDefinition = Pick<
	Workload,
	'ownerKind' | 'organizationId' | 'mode'
> &
	Partial<
		Pick<
			Workload,
			'ownerId' | 'osUser' | 'env' | 'processSettings' | 'cpuClass'
		>
	> &
	WorkloadNetworkRequest & {
		name?: string;
		capabilities?: GuestCapability[];
	};

export interface WorkloadAdmission {
	organizationLimits: Pick<
		EffectiveOrganizationLimits,
		'sandboxLimitedNetworkEgress'
	>;
	placement: Pick<ResolvedPlacement, 'request'>;
	shape: AdmittedWorkloadShape;
	volumes: WorkloadVolumeDto[] | undefined;
}

@Injectable()
export class WorkloadAdmissionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly volumeService: VolumeService,
		private readonly automaticPayments: AutomaticPaymentsService
	) {}

	async assertPaymentsSignable(
		workload: Pick<Workload, 'organizationId'>
	): Promise<void> {
		await this.automaticPayments.assertSignable(workload.organizationId);
	}

	async assertStartPayable(
		workload: Pick<Workload, 'organizationId'>
	): Promise<void> {
		const gap = await this.automaticPayments.gap(
			this.currentTransaction(),
			workload.organizationId
		);
		if (gap) throw new AutomaticPaymentsRequiredException(gap);
	}

	private currentTransaction(): EntityManager {
		return this.entityManager.fork({ keepTransactionContext: true });
	}

	async resolveVolumeIds(
		organizationId: string,
		references: string[]
	): Promise<string[]> {
		const found = await this.volumeService.getVolumesByIdOrName(
			organizationId,
			references
		);
		return references.map((reference) => {
			const volume = found.get(reference);
			if (!volume) {
				throw new BadRequestException(
					apiError(
						VolumeErrorCode.NOT_FOUND,
						`Volume ${reference} was not found. Check the volume ID or name.`
					)
				);
			}
			return volume.id;
		});
	}

	async resolveVolumes(
		organizationId: string,
		volumes?: WorkloadVolumeDto[]
	): Promise<WorkloadVolumeDto[] | undefined> {
		if (volumes === undefined || volumes.length === 0) {
			return volumes;
		}

		const volumeIds = await this.resolveVolumeIds(
			organizationId,
			volumes.map(({ volumeId }) => volumeId)
		);
		const resolved = volumes.map((volume, index) => ({
			...volume,
			volumeId: volumeIds[index],
		}));

		validateVolumeConfiguration(
			() => validateMountPaths(resolved),
			'Invalid volume mount configuration'
		);
		validateVolumeConfiguration(
			() => validateSubpaths(resolved),
			'Invalid volume subpath configuration'
		);

		return resolved;
	}

	newWorkload(
		definition: WorkloadDefinition,
		{ organizationLimits, placement, shape, volumes }: WorkloadAdmission
	): Workload {
		const workload = new Workload({
			ownerKind: definition.ownerKind,
			ownerId: definition.ownerId,
			name: definition.name,
		});
		workload.organizationId = definition.organizationId;
		workload.mode = definition.mode;
		workload.capabilities = normalizeWorkloadCapabilities(
			definition.capabilities
		);
		workload.osUser = definition.osUser ?? null;
		workload.env = definition.env ?? {};
		workload.processSettings = definition.processSettings ?? null;
		workload.cpu = shape.cpu;
		workload.cpuClass = admittedCpuClass({
			cpuClass: definition.cpuClass ?? CpuClass.DEDICATED,
			gpu: shape.gpu,
			wholeMachine: placement.request.wholeMachine,
		});
		workload.gpu = shape.gpu;
		workload.mem = shape.mem;
		workload.disk = shape.disk;
		assertCapabilityDisk(workload);
		assertGpuCapabilities(workload);
		applyPlacement(workload, placement);
		applyNetworkPolicy(workload, definition, organizationLimits);
		if (volumes !== undefined) {
			workload.volumes = volumes;
		}
		return workload;
	}
}

function applyNetworkPolicy(
	workload: Workload,
	request: WorkloadNetworkRequest,
	organizationLimits: Pick<
		EffectiveOrganizationLimits,
		'sandboxLimitedNetworkEgress'
	>
): void {
	assertOrganizationEgressBandwidth(
		organizationLimits.sandboxLimitedNetworkEgress,
		request.egressBandwidthBps
	);
	const { networkBlockAll, networkAllowList, domainAllowList } = request;
	assertBlockAllWithoutAllowLists(
		networkBlockAll,
		networkAllowList,
		domainAllowList
	);
	Object.assign(
		workload,
		networkSettingsUpdate(
			networkBlockAll,
			networkAllowList,
			domainAllowList,
			undefined
		)
	);
	workload.egressBandwidthBps =
		request.egressBandwidthBps ??
		(organizationLimits.sandboxLimitedNetworkEgress
			? MINIMUM_EGRESS_BANDWIDTH_BPS
			: null);
}

function validateVolumeConfiguration(
	validate: () => void,
	fallbackMessage: string
): void {
	try {
		validate();
	} catch (error) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.VOLUME_CONFIG_INVALID,
				error instanceof Error ? error.message : fallbackMessage
			),
			{ cause: error }
		);
	}
}
