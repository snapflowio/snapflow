/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { raw } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import {
	errorMessage,
	errorStack,
} from '../../../common/utils/error/error.util';
import { truncateErrorMessage } from '../../../common/utils/error/truncate-error-message.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { observeOperation } from '../../../infra/logging/utils/operation-observability.util';
import { MACHINE_OBSERVED_STATUS_LIMITS } from '../../../machine/constants/machine-desired-state.constants';
import { COMPUTE_HOLDING_RUNTIME_STATES } from '../../../machine/constants/machine-placement.constants';
import type {
	WorkloadObservedStatus,
	WorkloadObservedStatusAcknowledgement,
	WorkloadObservedStatusReport,
	WorkloadObservedStatusReportResult,
} from '../../../machine/dto/contract/workload-observed-status.dto';
import { Machine } from '../../../machine/entities/machine.entity';
import type { MachineSession } from '../../../machine/entities/machine-session.entity';
import { MachineSessionService } from '../../../machine/services/connection/machine-session.service';
import { MachineAssessmentService } from '../../../machine/services/qualification/machine-assessment.service';
import { MachineReliabilityService } from '../../../machine/services/qualification/machine-reliability.service';
import { convergenceExecutionResult } from '../../../machine/utils/desired-state/convergence-result.util';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import {
	CONVERGENCE_OUTCOME,
	OBSERVED_TRANSITION,
	type ObservedTransition,
} from '../../constants/workload-state-machine.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadPlacement } from '../../entities/workload-placement.entity';
import { WorkloadObservedStatusVerdict } from '../../enums/workload-observed-status-verdict.enum';
import { WorkloadCapacityReleasedEvent } from '../../events/workload-capacity-released.event';
import { WorkloadConflictException } from '../../exceptions/workload-conflict.exception';
import { STORE_OBSERVED_STATUS_SQL } from '../../queries/workload-observed-status.query';
import {
	endedByWorkload,
	runtimeConvergenceOutcome,
} from '../../utils/runtime/runtime-convergence.util';
import { WorkloadObservedStatusProjector } from './workload-observed-status.projector';

const INACTIVE_ASSIGNMENT_REASON =
	'The assignment is not active on this machine';

interface AcceptedStatus {
	acknowledgement: WorkloadObservedStatusAcknowledgement;
	attributed: boolean;
}

function unattributed(
	workloadId: string,
	verdict: WorkloadObservedStatusVerdict,
	reason?: string
): AcceptedStatus {
	return {
		acknowledgement: { workloadId, verdict, reason },
		attributed: false,
	};
}

@Injectable()
export class WorkloadObservedStatusService {
	private readonly logger = new Logger(WorkloadObservedStatusService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService,
		private readonly projector: WorkloadObservedStatusProjector,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly reliability: MachineReliabilityService,
		private readonly assessments: MachineAssessmentService
	) {}

	report(
		machineId: string,
		session: MachineSession,
		report: WorkloadObservedStatusReport
	): Promise<WorkloadObservedStatusReportResult> {
		return observeOperation(
			'machine.observed_status.report',
			{},
			() => this.processReport(machineId, session, report),
			{ 'machine.id': machineId }
		);
	}

	private async processReport(
		machineId: string,
		session: MachineSession,
		report: WorkloadObservedStatusReport
	): Promise<WorkloadObservedStatusReportResult> {
		await this.recordApplied(machineId, session, report.desiredStateRevision);
		const acknowledgements: WorkloadObservedStatusAcknowledgement[] = [];
		let attributed = false;
		let released = false;
		for (const status of report.statuses) {
			const accepted = await observeOperation(
				'machine.observed_status.accept',
				{},
				() => this.accept(machineId, session, status),
				{ 'workload.id': status.workloadId }
			);
			acknowledgements.push(accepted.acknowledgement);
			attributed ||= accepted.attributed;
			if (
				accepted.acknowledgement.verdict ===
				WorkloadObservedStatusVerdict.ACCEPTED
			) {
				const transition = await this.project(status);
				released ||=
					transition !== OBSERVED_TRANSITION.NONE &&
					!COMPUTE_HOLDING_RUNTIME_STATES.includes(status.state);
			}
		}
		if (attributed) {
			await this.entityManager.transactional((manager) =>
				this.assessments.assess(manager, machineId)
			);
		}
		if (released) {
			this.committedEvents.publish(
				WorkloadEvents.CAPACITY_RELEASED,
				new WorkloadCapacityReleasedEvent(machineId)
			);
		}
		return { acknowledgements };
	}

	private recordApplied(
		machineId: string,
		session: MachineSession,
		revision: number
	): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			await this.machineSessions.assertCurrent(manager, machineId, session.id);
			await manager.nativeUpdate(
				Machine,
				{ id: machineId },
				{
					appliedDesiredStateRevision: raw(
						'greatest("appliedDesiredStateRevision", least(?::bigint, "desiredStateRevision"))',
						[revision]
					),
				}
			);
		});
	}

	private async accept(
		machineId: string,
		session: MachineSession,
		status: WorkloadObservedStatus
	): Promise<AcceptedStatus> {
		return this.entityManager.transactional(async (manager) => {
			const receivedAt = await databaseNow(manager);
			await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				receivedAt
			);
			const placement = await manager.findOne(WorkloadPlacement, {
				workloadId: status.workloadId,
				machineId,
				releasedAt: null,
			});
			const workload =
				placement?.assignmentGeneration === status.assignmentGeneration
					? await manager.findOne(Workload, { id: status.workloadId })
					: null;
			if (!placement || !workload) {
				return unattributed(
					status.workloadId,
					WorkloadObservedStatusVerdict.STALE,
					INACTIVE_ASSIGNMENT_REASON
				);
			}
			if (status.observedSpecGeneration > workload.specGeneration) {
				return unattributed(
					workload.id,
					WorkloadObservedStatusVerdict.INVALID,
					`Spec generation ${status.observedSpecGeneration} was never issued`
				);
			}
			await this.store(manager, machineId, status, receivedAt);
			return {
				acknowledgement: {
					workloadId: workload.id,
					verdict: WorkloadObservedStatusVerdict.ACCEPTED,
				},
				attributed: await this.attribute(
					manager,
					workload,
					placement,
					session,
					status,
					receivedAt
				),
			};
		});
	}

	private async store(
		manager: EntityManager,
		machineId: string,
		status: WorkloadObservedStatus,
		receivedAt: Date
	): Promise<void> {
		await manager.execute(STORE_OBSERVED_STATUS_SQL, [
			status.workloadId,
			machineId,
			status.assignmentGeneration,
			status.observedSpecGeneration,
			status.state,
			status.errorReason === undefined
				? null
				: truncateErrorMessage(
						status.errorReason,
						MACHINE_OBSERVED_STATUS_LIMITS.maximumErrorReasonLength
					),
			status.recoverable,
			status.daemonVersion ?? null,
			status.forkDiskGib,
			status.workloadReadyAt === undefined
				? null
				: new Date(status.workloadReadyAt),
			status.termination ? new Date(status.termination.at) : null,
			JSON.stringify(status.containers),
			new Date(status.observedAt),
			receivedAt,
		]);
	}

	private async attribute(
		manager: EntityManager,
		workload: Workload,
		placement: WorkloadPlacement,
		session: MachineSession,
		status: WorkloadObservedStatus,
		recordedAt: Date
	): Promise<boolean> {
		const outcome = runtimeConvergenceOutcome(
			workload.runtimeLifecycle,
			status
		);
		if (
			!status.result ||
			outcome === CONVERGENCE_OUTCOME.PENDING ||
			(outcome === CONVERGENCE_OUTCOME.FAILED && endedByWorkload(status)) ||
			status.observedSpecGeneration !== workload.specGeneration
		) {
			return false;
		}
		return this.reliability.recordSandboxConvergence(manager, {
			placement,
			workload,
			machineSessionId: session.id,
			specGeneration: status.observedSpecGeneration,
			result: convergenceExecutionResult(
				status.result,
				outcome === CONVERGENCE_OUTCOME.SUCCEEDED
			),
			observedAt: recordedAt,
		});
	}

	private async project(
		status: WorkloadObservedStatus
	): Promise<ObservedTransition> {
		try {
			return await observeOperation(
				'machine.observed_status.project',
				{},
				() => this.projector.project(status),
				{ 'workload.id': status.workloadId }
			);
		} catch (error) {
			if (error instanceof WorkloadConflictException) {
				this.logger.debug(
					`Workload ${status.workloadId} changed while its observed status was projected`
				);
				return OBSERVED_TRANSITION.NONE;
			}
			this.logger.error(
				`Failed to project the observed status of workload ${status.workloadId}: ${errorMessage(error)}`,
				errorStack(error)
			);
			return OBSERVED_TRANSITION.NONE;
		}
	}
}
