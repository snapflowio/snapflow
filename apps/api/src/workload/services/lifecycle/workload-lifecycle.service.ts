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
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { enqueueAbuseDestructionEvidence } from '../../../notification/utils/notice-outbox.util';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { workloadQuotaUsage } from '../../../organization/utils/organization-usage.util';
import {
	type PlacementUpdate,
	WorkloadPlacementControlService,
} from '../../../placement/services/workload-placement-control.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { assertBoundSecretsUsable } from '../../../secrets/utils/bound-secret-assertions.util';
import { Volume } from '../../../volume/entities/volume.entity';
import { assertVolumesOnMachines } from '../../../volume/utils/volume-home.util';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import { PENDING_DESTROYABLE_STATES } from '../../constants/workload-state-machine.constants';
import {
	FORCED_STOP,
	GRACEFUL_STOP,
} from '../../constants/workload-stop.constants';
import type { MoveSandboxDto, StartSandboxDto } from '../../dto/placement.dto';
import type { WorkloadStopRequest } from '../../dto/stop-workload-query.dto';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadDestroyedEvent } from '../../events/workload-destroyed.event';
import { WorkloadStartedEvent } from '../../events/workload-started.event';
import { WorkloadStoppedEvent } from '../../events/workload-stopped.event';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { WorkloadPriceChangeManager } from '../../managers/workload-price-change.manager';
import { WorkloadRepository } from '../../repositories/workload.repository';
import type { StartAdmission } from '../../types/start-admission.types';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import { STOPPED_RUNTIME_INTENT } from '../../utils/runtime/workload-runtime-intent.util';
import { abandonedBackup } from '../../utils/state/abandoned-backup.util';
import {
	assertWorkloadStartable,
	assertWorkloadStoppable,
	FORCE_STOPPABLE_STATES,
	stopsGracefully,
	strandedOnMachine,
} from '../../utils/state/workload-lifecycle-assertions.util';
import { CLEARED_TERMINATION } from '../../utils/state/workload-termination.util';
import { WorkloadAdmissionService } from '../admission/workload-admission.service';
import { WorkloadQuotaService } from '../runtime/workload-quota.service';
import {
	startOriginDesiredState,
	WorkloadStartWaitService,
} from './workload-start-wait.service';

const ABUSE_HOLD_STOPPED_STATES: ReadonlySet<WorkloadDesiredState> = new Set([
	WorkloadDesiredState.STARTED,
	WorkloadDesiredState.PAUSED,
]);

type StartChanges = PlacementUpdate &
	Partial<
		Pick<Workload, 'state' | 'machineId' | 'prevMachineId' | 'recoverable'>
	>;

@Injectable()
export class WorkloadLifecycleService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly quota: WorkloadQuotaService,
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly organizations: OrganizationService,
		private readonly placements: WorkloadPlacementResolverService,
		private readonly placementControl: WorkloadPlacementControlService,
		private readonly priceChanges: WorkloadPriceChangeManager,
		private readonly startWaits: WorkloadStartWaitService,
		private readonly admission: WorkloadAdmissionService,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	async destroy(
		found: Workload,
		assertDestroyable?: (manager: EntityManager) => Promise<void>
	): Promise<Workload> {
		const workload = (await this.withdrawStart(found)) ?? found;

		if (
			workload.pending &&
			(workload.desiredState === WorkloadDesiredState.DESTROYED ||
				!PENDING_DESTROYABLE_STATES.has(workload.state))
		) {
			throw new StateChangeInProgressException();
		}

		const updatedWorkload = await this.workloadRepository.updateWhere(
			workload.id,
			{
				updateData: Workload.getSoftDeleteUpdate(workload),
				whereCondition: { pending: workload.pending, state: workload.state },
				assertLocked: async (manager) => {
					if (assertDestroyable) await assertDestroyable(manager);
					await enqueueAbuseDestructionEvidence(manager, workload.id);
				},
			}
		);

		this.committedEvents.publish(
			WorkloadEvents.DESTROYED,
			new WorkloadDestroyedEvent(updatedWorkload)
		);
		return updatedWorkload;
	}

	async start(
		workload: Workload,
		input: StartSandboxDto,
		admit: StartAdmission
	): Promise<Workload> {
		if (
			workload.state === WorkloadState.STARTED &&
			workload.desiredState === WorkloadDesiredState.STARTED
		) {
			return workload;
		}
		await this.assertStartable(workload);
		await this.priceChanges.applyBeforeStart(workload.id);
		return this.requestStart(
			workload,
			workload.organizationId,
			await this.placementControl.prepareStart(workload, input),
			admit
		);
	}

	async move(
		workload: Workload,
		input: MoveSandboxDto,
		admit: StartAdmission
	): Promise<Workload> {
		await this.assertStartable(workload);
		return this.requestStart(
			workload,
			workload.organizationId,
			await this.placementControl.prepareMove(workload, input),
			admit
		);
	}

	async startFromBackup(
		workload: Workload,
		admit: StartAdmission
	): Promise<Workload> {
		await this.assertVolumesOnMachines(workload);
		await this.placementControl.assertStartAffordable(workload);
		return this.requestStart(
			workload,
			workload.organizationId,
			{
				state: WorkloadState.ARCHIVED,
				machineId: null,
				recoverable: false,
				...(workload.machineId && { prevMachineId: workload.machineId }),
			},
			admit
		);
	}

	private async assertStartable(workload: Workload): Promise<void> {
		assertWorkloadStartable(workload);
		await this.assertVolumesOnMachines(workload);
	}

	private async assertVolumesOnMachines({
		organizationId,
		volumes,
	}: Workload): Promise<void> {
		if (volumes.length === 0) return;
		await assertVolumesOnMachines(
			this.entityManager,
			await this.entityManager.find(Volume, {
				id: { $in: volumes.map(({ volumeId }) => volumeId) },
				organizationId,
			})
		);
	}

	private async requestStart(
		workload: Workload,
		organizationId: string,
		changes: StartChanges,
		admit: StartAdmission
	): Promise<Workload> {
		await this.organizations.assertActive(organizationId);
		await assertBoundSecretsUsable(this.entityManager, workload.id);
		await this.admission.assertStartPayable(workload);
		const organizationLimits =
			await this.organizationLimitsService.get(organizationId);
		const startWaitUntil = await this.startWaits.deadline();

		return this.entityManager.transactional(async (manager) => {
			await admit(manager);
			await this.quota.validateOrganizationQuotas(manager, {
				organizationLimits,
				usage: workloadQuotaUsage(workload),
				ephemeral: isEphemeral(workload),
				excludeWorkloadIds: [workload.id],
			});

			const updatedWorkload = await this.workloadRepository.updateWhere(
				workload.id,
				{
					updateData: {
						...changes,
						pending: true,
						desiredState: WorkloadDesiredState.STARTED,
						...CLEARED_TERMINATION,
						preemptedAt: null,
						errorReason: null,
						startWaitUntil,
					},
					whereCondition: { pending: false, state: workload.state },
				}
			);

			this.committedEvents.publish(
				WorkloadEvents.STARTED,
				new WorkloadStartedEvent(updatedWorkload)
			);

			return updatedWorkload;
		});
	}

	async stop(
		workload: Workload,
		stop: WorkloadStopRequest = GRACEFUL_STOP,
		{
			destroy = false,
			assertStoppable,
		}: {
			destroy?: boolean;
			assertStoppable?: (manager: EntityManager) => Promise<void>;
		} = {}
	): Promise<Workload> {
		const withdrawn = await this.withdrawStart(workload);
		if (withdrawn) return withdrawn;

		if (
			workload.awaitsAutomaticRestart() ||
			(!destroy && strandedOnMachine(workload))
		) {
			return this.settleStopped(workload, stop, assertStoppable);
		}

		if (stop.force && stopsGracefully(workload)) {
			return this.escalateToForceStop(workload, stop);
		}

		assertWorkloadStoppable(workload);

		const updatedWorkload = await this.workloadRepository.updateWhere(
			workload.id,
			{
				updateData: destroy
					? Workload.getSoftDeleteUpdate(workload)
					: {
							pending: true,
							desiredState: WorkloadDesiredState.STOPPED,
							fundsStoppedAt: null,
							stopRequest: stop,
						},
				whereCondition: {
					pending: workload.pending,
					pausedForPayment: workload.pausedForPayment,
					desiredState: workload.desiredState,
					state: workload.state,
				},
				assertLocked: destroy
					? (manager) => enqueueAbuseDestructionEvidence(manager, workload.id)
					: assertStoppable,
			}
		);

		if (destroy) {
			this.committedEvents.publish(
				WorkloadEvents.DESTROYED,
				new WorkloadDestroyedEvent(updatedWorkload)
			);
		} else {
			this.committedEvents.publish(
				WorkloadEvents.STOPPED,
				new WorkloadStoppedEvent(updatedWorkload)
			);
		}

		return updatedWorkload;
	}

	async holdForAbuse(
		workloadId: string,
		stop: WorkloadStopRequest = FORCED_STOP
	): Promise<void> {
		const held = await this.workloadRepository.updateWhere(workloadId, {
			updateData: { abuseHold: true },
			whereCondition: { state: { $ne: WorkloadState.DESTROYED } },
		});
		const running =
			ABUSE_HOLD_STOPPED_STATES.has(held.desiredState) ||
			(stop.force && stopsGracefully(held));
		if (held.isErrored() || !running) return;
		try {
			await this.stop(held, stop);
		} catch (error) {
			if (!(error instanceof StateChangeInProgressException)) throw error;
		}
	}

	async cancelHeldStart(workload: Workload): Promise<void> {
		if (
			await this.startWaits.withdraw(workload, {
				errorReason: null,
				fundsStoppedAt: null,
			})
		) {
			return;
		}
		await this.settleStopped(workload, FORCED_STOP);
	}

	private async settleStopped(
		workload: Workload,
		stop: WorkloadStopRequest,
		assertLocked?: (manager: EntityManager) => Promise<void>
	): Promise<Workload> {
		const stopped = await this.workloadRepository.updateWhere(workload.id, {
			updateData: {
				state: WorkloadState.STOPPED,
				desiredState: WorkloadDesiredState.STOPPED,
				pending: false,
				startWaitUntil: null,
				fundsStoppedAt: null,
				stopRequest: stop,
				...abandonedBackup(workload),
			},
			whereCondition: {
				state: workload.state,
				desiredState: WorkloadDesiredState.STARTED,
			},
			assertLocked,
			runtimeIntent: STOPPED_RUNTIME_INTENT,
		});
		this.committedEvents.publish(
			WorkloadEvents.STOPPED,
			new WorkloadStoppedEvent(stopped)
		);
		return stopped;
	}

	private escalateToForceStop(
		workload: Workload,
		stop: WorkloadStopRequest
	): Promise<Workload> {
		return this.workloadRepository.updateWhere(workload.id, {
			updateData: {
				state: WorkloadState.STOPPING,
				stopRequest: { ...workload.stopRequest, ...stop },
			},
			whereCondition: {
				machineId: workload.machineId,
				state: { $in: [...FORCE_STOPPABLE_STATES] },
				desiredState: WorkloadDesiredState.STOPPED,
			},
			runtimeIntent: STOPPED_RUNTIME_INTENT,
		});
	}

	private async withdrawStart(workload: Workload): Promise<Workload | null> {
		if (!startOriginDesiredState(workload)) return null;
		const withdrawn = await this.startWaits.withdraw(workload, {
			errorReason: null,
			fundsStoppedAt: null,
		});
		if (!withdrawn) throw new StateChangeInProgressException();
		return withdrawn;
	}
}
