/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineRuntimeFeature } from '../../../machine/enums/machine-runtime-feature.enum';
import { machineSupports } from '../../../machine/utils/machine-runtime-feature.util';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { getEffectivePerWorkloadLimits } from '../../../organization/utils/workload-limits.util';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { SecretService } from '../../../secrets/services/secret.service';
import { PAUSE_WITH_MANAGED_SECRETS_UNSUPPORTED } from '../../constants/workload.constants';
import type { ResizeWorkloadDto } from '../../dto/resize-workload.dto';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadPlacementErrorCode } from '../../enums/workload-placement-error-code.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { WorkloadNotPlacedException } from '../../exceptions/workload-not-placed.exception';
import { WorkloadRepository } from '../../repositories/workload.repository';
import type { WorkloadQuotaRequest } from '../../types/workload-quota.types';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import {
	changesResources,
	type RequestedResources,
	requestedResources,
} from '../../utils/runtime/requested-resources.util';
import {
	assertBlockAllWithoutAllowLists,
	assertExplicitUnblockPolicy,
	assertOrganizationEgressBandwidth,
	networkSettingsUpdate,
} from '../../utils/runtime/workload-network-settings.util';
import {
	STARTED_RUNTIME_INTENT,
	STOPPED_RUNTIME_INTENT,
} from '../../utils/runtime/workload-runtime-intent.util';
import { WorkloadQuotaService } from './workload-quota.service';

const STOPPED_RESIZE_QUOTA_DELTA = { cpu: 0, memory: 0, gpu: 0 } as const;
const NO_RESOURCE_CHANGES_MESSAGE =
	'It already has these resources. Change at least one value to resize it.';

@Injectable()
export class WorkloadRuntimeOperationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService,
		private readonly organizations: OrganizationService,
		private readonly placements: WorkloadPlacementResolverService,
		private readonly secretService: SecretService,
		private readonly quota: WorkloadQuotaService,
		private readonly machineScheduling: MachineSchedulingService
	) {}

	async pause(workload: Workload): Promise<Workload> {
		if (workload.state !== WorkloadState.STARTED) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'Only a started sandbox can be paused. Start the sandbox, then pause it.'
				)
			);
		}

		if (workload.pending) {
			throw new StateChangeInProgressException();
		}
		if (workload.gpu > 0) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.PAUSE_NOT_SUPPORTED,
					'GPU sandboxes cannot be paused. Stop the sandbox instead.'
				)
			);
		}
		if (await this.secretService.hasManagedSecrets(workload.id)) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.PAUSE_NOT_SUPPORTED,
					PAUSE_WITH_MANAGED_SECRETS_UNSUPPORTED
				)
			);
		}

		if (!workload.machineId) {
			throw new NotFoundException(
				apiError(
					WorkloadErrorCode.NOT_PLACED,
					`Sandbox ${workload.id} is not placed on a machine. Start the sandbox, then try again.`
				)
			);
		}
		const machine = await this.entityManager.findOneOrFail(Machine, {
			id: workload.machineId,
		});
		if (!machineSupports(machine, MachineRuntimeFeature.CHECKPOINT)) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.PAUSE_NOT_SUPPORTED,
					'The machine running this sandbox cannot pause sandboxes. Stop the sandbox instead.'
				)
			);
		}

		return this.workloadRepository.updateWhere(workload.id, {
			updateData: {
				state: WorkloadState.PAUSING,
				desiredState: WorkloadDesiredState.PAUSED,
				pending: true,
			},
			whereCondition: {
				state: WorkloadState.STARTED,
				pending: false,
			},
			runtimeIntent: { lifecycle: WorkloadLifecycle.PAUSED },
		});
	}

	async resize(
		workload: Workload,
		resizeDto: ResizeWorkloadDto
	): Promise<Workload> {
		const resources = resizedResources(workload, resizeDto);
		const quotaRequest = await this.admitResources(workload, resources);

		return this.entityManager.transactional(async (manager) => {
			if (quotaRequest) {
				await this.quota.validateOrganizationQuotas(manager, quotaRequest);
			}
			return this.workloadRepository.updateWhere(workload.id, {
				updateData: {
					state: WorkloadState.RESIZING,
					requestedResources: resources,
					stopRequest: null,
					errorReason: null,
				},
				whereCondition: {
					pending: false,
					state: WorkloadState.STOPPED,
					specGeneration: workload.specGeneration,
				},
				runtimeIntent: STOPPED_RUNTIME_INTENT,
			});
		});
	}

	async admitResources(
		workload: Workload,
		resources: RequestedResources
	): Promise<WorkloadQuotaRequest | null> {
		const quotaRequest = await this.resizeQuotaRequest(workload, resources);
		if (!workload.machineId || workload.runtimeLifecycle === null) {
			throw new WorkloadNotPlacedException();
		}
		if (
			!(await this.machineScheduling.machineAccepts(workload.machineId, {
				...workloadSchedulingParameters({ ...workload, ...resources }),
				diskGiB: resources.disk - workload.disk,
				resident: true,
			}))
		) {
			throw new ConflictException(
				apiError(
					WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE,
					'The machine has no room for these resources. Choose smaller resources, or move to another machine and resize there.'
				)
			);
		}
		return quotaRequest;
	}

	private async resizeQuotaRequest(
		workload: Workload,
		resources: RequestedResources
	): Promise<WorkloadQuotaRequest | null> {
		await this.organizations.assertActive(workload.organizationId);
		const organizationLimits = await this.organizationLimitsService.get(
			workload.organizationId
		);

		const quota = await this.quotas.find(workload.organizationId);

		await this.quota.assertPerWorkloadLimits({
			organizationId: workload.organizationId,
			requested: {
				cpu: resources.cpu,
				memory: resources.mem,
				disk: resources.disk,
			},
			ephemeral: isEphemeral(workload),
			limits: getEffectivePerWorkloadLimits(
				organizationLimits,
				quota,
				workload.gpu > 0
			),
		});

		const diskDelta = resources.disk - workload.disk;
		if (diskDelta === 0) {
			return null;
		}
		return {
			organizationLimits,
			usage: { ...STOPPED_RESIZE_QUOTA_DELTA, disk: diskDelta },
			ephemeral: isEphemeral(workload),
			quota,
			gpuEnabled: workload.gpu > 0,
		};
	}

	async updateNetworkSettings(
		workload: Workload,
		networkBlockAll?: boolean,
		networkAllowList?: string,
		domainAllowList?: string,
		egressBandwidthBps?: number | null
	): Promise<Workload> {
		assertOrganizationEgressBandwidth(
			(await this.organizationLimitsService.get(workload.organizationId))
				.sandboxLimitedNetworkEgress,
			egressBandwidthBps
		);
		if (workload.state !== WorkloadState.STARTED) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'The network policy can only be changed while it is started. Start it, then try again.'
				)
			);
		}
		if (workload.pending) {
			throw new StateChangeInProgressException();
		}
		assertBlockAllWithoutAllowLists(
			networkBlockAll,
			networkAllowList,
			domainAllowList
		);
		assertExplicitUnblockPolicy(
			workload.networkBlockAll,
			networkBlockAll,
			networkAllowList,
			domainAllowList
		);

		return this.workloadRepository.updateWhere(workload.id, {
			updateData: networkSettingsUpdate(
				networkBlockAll,
				networkAllowList,
				domainAllowList,
				egressBandwidthBps
			),
			whereCondition: {
				state: WorkloadState.STARTED,
				pending: false,
				specGeneration: workload.specGeneration,
			},
			runtimeIntent: STARTED_RUNTIME_INTENT,
		});
	}
}

function resizedResources(
	workload: Workload,
	resizeDto: ResizeWorkloadDto
): RequestedResources {
	if (workload.state !== WorkloadState.STOPPED) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.STATE_INVALID,
				'It must be stopped to change its resources. Stop it, then resize it.'
			)
		);
	}

	if (workload.pending) {
		throw new StateChangeInProgressException();
	}

	if (
		resizeDto.cpu === undefined &&
		resizeDto.cpuClass === undefined &&
		resizeDto.memory === undefined &&
		resizeDto.disk === undefined
	) {
		throw new BadRequestException(
			apiError(WorkloadErrorCode.RESIZE_INVALID, NO_RESOURCE_CHANGES_MESSAGE)
		);
	}

	const resources = requestedResources(workload, resizeDto);
	if (!changesResources(workload, resources)) {
		throw new BadRequestException(
			apiError(WorkloadErrorCode.RESIZE_INVALID, NO_RESOURCE_CHANGES_MESSAGE)
		);
	}
	return resources;
}
