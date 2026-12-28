/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { truncateErrorMessage } from '../../../common/utils/error/truncate-error-message.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { recordOperationDuration } from '../../../infra/logging/utils/operation-observability.util';
import { MACHINE_OBSERVED_STATUS_LIMITS } from '../../../machine/constants/machine-desired-state.constants';
import type { WorkloadObservedStatus } from '../../../machine/dto/contract/workload-observed-status.dto';
import { consecutiveConvergenceFailures } from '../../../machine/queries/workload-convergence-failure.query';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import {
	MACHINE_EXCLUDING_START_ERROR_CODES,
	OBSERVED_TRANSITION,
	type ObservedTransition,
	RESIZE_FAILED_DEFAULT_REASON,
	RUNNING_LIFECYCLES,
	TIMED_OUT_START_ATTEMPTS,
} from '../../constants/workload-state-machine.constants';
import { FORCED_STOP } from '../../constants/workload-stop.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadRuntimeState } from '../../enums/workload-runtime-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadArchivedEvent } from '../../events/workload-archived.event';
import { WorkloadStartedEvent } from '../../events/workload-started.event';
import { WorkloadStoppedEvent } from '../../events/workload-stopped.event';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { createRelocatable } from '../../utils/runtime/create-relocation.util';
import { enqueuePaymentHoldNotice } from '../../utils/runtime/payment-hold-notice.util';
import { runtimeConvergenceErrorReason } from '../../utils/runtime/runtime-convergence.util';
import {
	STOPPED_RUNTIME_INTENT,
	type WorkloadRuntimeIntent,
} from '../../utils/runtime/workload-runtime-intent.util';
import { abandonedBackup } from '../../utils/state/abandoned-backup.util';
import { stopReason } from '../../utils/state/stop-reason.util';
import {
	CLEARED_TERMINATION,
	crashedTermination,
	isUnexpectedTermination,
	terminationFields,
} from '../../utils/state/workload-termination.util';
import { WorkloadStateMachine } from '../../values/workload-state-machine.value';
import { WorkloadStartWaitService } from '../lifecycle/workload-start-wait.service';
import { WorkloadNetworkControlService } from '../runtime/workload-network-control.service';

const RESETTABLE_BACKUP_STATES: ReadonlySet<BackupState> = new Set([
	BackupState.ERROR,
	BackupState.COMPLETED,
]);

interface ProjectionContext {
	workload: Workload;
	status: WorkloadObservedStatus;
}

type TransitionHandler = (context: ProjectionContext) => Promise<Workload>;

function machineFailedStart({ result }: WorkloadObservedStatus): boolean {
	return result
		? MACHINE_EXCLUDING_START_ERROR_CODES.has(result.errorCode)
		: false;
}

function awaitsRecovery({
	state,
	recoverable,
}: Pick<Workload, 'state' | 'recoverable'>): boolean {
	return state === WorkloadState.ERROR && recoverable;
}

@Injectable()
export class WorkloadObservedStatusProjector {
	private readonly logger = new Logger(WorkloadObservedStatusProjector.name);
	private readonly handlers: Readonly<
		Record<
			Exclude<ObservedTransition, typeof OBSERVED_TRANSITION.NONE>,
			TransitionHandler
		>
	> = {
		[OBSERVED_TRANSITION.STARTED]: (context) => this.started(context),
		[OBSERVED_TRANSITION.STOPPED]: ({ workload, status }) =>
			this.apply(workload, {
				state: WorkloadState.STOPPED,
				errorReason: stopReason(workload),
				...terminationFields(status.termination),
				...Workload.getBackupStateUpdate(BackupState.NONE),
			}),
		[OBSERVED_TRANSITION.BACKUP_OUTDATED]: (context) =>
			this.backupOutdated(context),
		[OBSERVED_TRANSITION.MIGRATED]: ({ workload }) =>
			this.apply(workload, {
				state: WorkloadState.STOPPED,
				errorReason: null,
				prevMachineId: null,
			}),
		[OBSERVED_TRANSITION.RESIZED]: (context) => this.resized(context),
		[OBSERVED_TRANSITION.RECOVERED]: (context) => this.recovered(context),
		[OBSERVED_TRANSITION.PAUSED]: ({ workload }) =>
			this.apply(workload, { state: WorkloadState.PAUSED, errorReason: null }),
		[OBSERVED_TRANSITION.HELD_FOR_PAYMENT]: (context) =>
			this.heldForPayment(context),
		[OBSERVED_TRANSITION.DESTROYED]: ({ workload }) =>
			this.apply(workload, {
				state: WorkloadState.DESTROYED,
				errorReason: null,
			}),
		[OBSERVED_TRANSITION.ARCHIVED]: ({ workload }) =>
			this.apply(workload, {
				state: WorkloadState.ARCHIVED,
				machineId: null,
				errorReason: null,
				recoverable: false,
			}),
		[OBSERVED_TRANSITION.STOPPED_UNEXPECTEDLY]: (context) =>
			this.stoppedUnexpectedly(context),
		[OBSERVED_TRANSITION.FAILED]: (context) =>
			this.apply(context.workload, this.failure(context)),
		[OBSERVED_TRANSITION.CREATE_FAILED]: (context) =>
			this.apply(context.workload, {
				...this.failure(context),
				machineId: null,
			}),
		[OBSERVED_TRANSITION.START_RETRY]: (context) => this.retryStart(context),
		[OBSERVED_TRANSITION.MIGRATION_FAILED]: ({ workload }) =>
			this.apply(workload, {
				state: WorkloadState.STOPPED,
				machineId: null,
				prevMachineId: null,
			}),
		[OBSERVED_TRANSITION.RESIZE_FAILED]: ({ workload, status }) =>
			this.apply(
				workload,
				{
					state: WorkloadState.STOPPED,
					errorReason: truncateErrorMessage(
						status.errorReason ?? RESIZE_FAILED_DEFAULT_REASON,
						MACHINE_OBSERVED_STATUS_LIMITS.maximumErrorReasonLength
					),
				},
				STOPPED_RUNTIME_INTENT
			),
		[OBSERVED_TRANSITION.RECOVERY_FAILED]: (context) =>
			this.apply(context.workload, this.failure(context)),
	};

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly networkControls: WorkloadNetworkControlService,
		private readonly startWaits: WorkloadStartWaitService
	) {}

	async project(status: WorkloadObservedStatus): Promise<ObservedTransition> {
		const workload = await this.entityManager.findOne(
			Workload,
			{ id: status.workloadId },
			{ populate: ['runtimeSpec', 'runtimeDirectives'], refresh: true }
		);
		if (!workload) return OBSERVED_TRANSITION.NONE;
		const transition = new WorkloadStateMachine({
			state: workload.state,
			desiredState: workload.desiredState,
			specGeneration: workload.specGeneration,
			runtimeLifecycle: workload.runtimeLifecycle,
			backupState: workload.backupState,
			lastBackupAt: workload.lastBackupAt,
			stateChangedAt: workload.stateChangedAt,
			terminatedAt: workload.terminatedAt,
			recoverable: workload.recoverable,
			pausedForPayment: workload.pausedForPayment,
			recoveryRequested: workload.runtimeDirectives?.recovery !== undefined,
			createRelocatable: createRelocatable(workload),
		}).transitionFor(status);
		if (transition === OBSERVED_TRANSITION.NONE) return transition;
		this.logger.debug(
			`Workload ${workload.id} observed ${status.state} at generation ${status.observedSpecGeneration}: ${transition}`
		);
		await this.handlers[transition]({ workload, status });
		return transition;
	}

	private async started({
		workload,
		status,
	}: ProjectionContext): Promise<Workload> {
		const started = await this.apply(workload, {
			state: WorkloadState.STARTED,
			errorReason: null,
			...CLEARED_TERMINATION,
			recoverable: false,
			prevMachineId: null,
			startWaitUntil: null,
			fundsStoppedAt: null,
			...(status.daemonVersion && { daemonVersion: status.daemonVersion }),
			...this.backupReset(workload),
		});
		if (workload.state === WorkloadState.CREATING) {
			recordOperationDuration(
				'sandbox.await_started',
				Math.max(0, millisecondsBetween(workload.createdAt, started.updatedAt)),
				{ 'sandbox.lifecycle': 'create' }
			);
		}
		return started.abuseHold
			? this.stopHeld(started)
			: this.networkControls.converge(started);
	}

	private async backupOutdated({
		workload,
		status,
	}: ProjectionContext): Promise<Workload> {
		const updated = await this.apply(workload, {
			...Workload.getBackupStateUpdate(BackupState.NONE),
			...(workload.desiredState !== WorkloadDesiredState.STARTED &&
				terminationFields(status.termination)),
		});
		if (updated.desiredState === WorkloadDesiredState.ARCHIVED) {
			this.committedEvents.publish(
				WorkloadEvents.ARCHIVED,
				new WorkloadArchivedEvent(updated)
			);
		}
		return updated;
	}

	private async stopHeld(workload: Workload): Promise<Workload> {
		const stopped = await this.apply(workload, {
			desiredState: WorkloadDesiredState.STOPPED,
			pending: true,
			stopRequest: FORCED_STOP,
		});
		this.committedEvents.publish(
			WorkloadEvents.STOPPED,
			new WorkloadStoppedEvent(stopped)
		);
		return stopped;
	}

	private stoppedUnexpectedly({
		workload,
		status,
	}: ProjectionContext): Promise<Workload> {
		const termination =
			status.termination ?? crashedTermination(status.observedAt);
		const stopped = {
			state: WorkloadState.STOPPED,
			...terminationFields(termination),
			errorReason: null,
			recoverable: false,
			...Workload.getBackupStateUpdate(BackupState.NONE),
		};
		if (
			status.restarting &&
			isUnexpectedTermination(termination.reason) &&
			!workload.abuseHold &&
			workload.desiredState === WorkloadDesiredState.STARTED
		) {
			return this.apply(workload, stopped);
		}
		return this.apply(
			workload,
			{
				...stopped,
				...(workload.desiredState !== WorkloadDesiredState.DESTROYED && {
					desiredState: WorkloadDesiredState.STOPPED,
				}),
			},
			STOPPED_RUNTIME_INTENT
		);
	}

	private async retryStart(context: ProjectionContext): Promise<Workload> {
		if (await this.startAttemptsExhausted(context)) {
			return this.handlers[
				context.workload.state === WorkloadState.CREATING
					? OBSERVED_TRANSITION.CREATE_FAILED
					: OBSERVED_TRANSITION.FAILED
			](context);
		}
		return this.returnToStartOrigin(context);
	}

	private async startAttemptsExhausted({
		workload,
		status,
	}: ProjectionContext): Promise<boolean> {
		return (
			status.result?.errorCode === JobErrorCode.DEADLINE_EXCEEDED &&
			(await consecutiveConvergenceFailures(
				this.entityManager,
				workload.id,
				JobErrorCode.DEADLINE_EXCEEDED
			)) >= TIMED_OUT_START_ATTEMPTS
		);
	}

	private async returnToStartOrigin(
		context: ProjectionContext
	): Promise<Workload> {
		const returned = await this.returnedToStartOrigin(context);
		const { startWaitUntil } = context.workload;
		if (startWaitUntil) {
			const now = await databaseNow(this.entityManager);
			if (startWaitUntil <= now) await this.startWaits.settle(returned, now);
		}
		return returned;
	}

	private async returnedToStartOrigin({
		workload,
		status,
	}: ProjectionContext): Promise<Workload> {
		const startWaitUntil =
			workload.startWaitUntil ?? (await this.startWaits.deadline());
		if (workload.state === WorkloadState.STARTING) {
			return this.apply(
				workload,
				{
					state: WorkloadState.STOPPED,
					startWaitUntil,
					...(status.result?.errorCode === JobErrorCode.DEADLINE_EXCEEDED &&
						abandonedBackup(workload)),
				},
				STOPPED_RUNTIME_INTENT
			);
		}
		return this.apply(
			workload,
			workload.isBuiltFromDockerfile()
				? {
						state: WorkloadState.PENDING_BUILD,
						machineId: null,
						startWaitUntil,
					}
				: {
						state: WorkloadState.PENDING_PLACEMENT,
						machineId: null,
						...(machineFailedStart(status) && {
							prevMachineId: workload.machineId,
						}),
						startWaitUntil,
					}
		);
	}

	private resized({ workload }: ProjectionContext): Promise<Workload> {
		return this.apply(workload, {
			...workload.requestedResources,
			state: WorkloadState.STOPPED,
		});
	}

	private async recovered({ workload }: ProjectionContext): Promise<Workload> {
		const updated = await this.apply(workload, {
			state: WorkloadState.STOPPED,
			errorReason: null,
			recoverable: false,
			...this.backupReset(workload),
		});
		if (updated.desiredState === WorkloadDesiredState.STARTED) {
			this.committedEvents.publish(
				WorkloadEvents.STARTED,
				new WorkloadStartedEvent(updated)
			);
		}
		return updated;
	}

	private heldForPayment({ workload }: ProjectionContext): Promise<Workload> {
		return this.entityManager.transactional(
			async (manager) => {
				const held = await this.apply(workload, {
					state: WorkloadState.PAUSED,
					pausedForPayment: true,
					errorReason: null,
					recoverable: false,
				});
				await manager.flush();
				await enqueuePaymentHoldNotice(manager, held);
				return held;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private failure({ workload, status }: ProjectionContext): Partial<Workload> {
		return {
			state: WorkloadState.ERROR,
			errorReason: truncateErrorMessage(
				runtimeConvergenceErrorReason(
					workload.runtimeLifecycle,
					status.state,
					status.errorReason,
					status.result?.errorCode
				),
				MACHINE_OBSERVED_STATUS_LIMITS.maximumErrorReasonLength
			),
			recoverable:
				status.state === WorkloadRuntimeState.ERROR &&
				(status.recoverable || awaitsRecovery(workload)),
			...(status.state !== WorkloadRuntimeState.MISSING &&
				workload.runtimeLifecycle !== null &&
				RUNNING_LIFECYCLES.has(workload.runtimeLifecycle) &&
				abandonedBackup(workload)),
		};
	}

	private backupReset(workload: Workload): Partial<Workload> {
		return RESETTABLE_BACKUP_STATES.has(workload.backupState)
			? Workload.getBackupStateUpdate(BackupState.NONE)
			: {};
	}

	private apply(
		workload: Workload,
		updateData: Partial<Workload>,
		runtimeIntent?: WorkloadRuntimeIntent
	): Promise<Workload> {
		return this.workloadRepository.updateWhere(workload.id, {
			updateData: { pausedForPayment: false, ...updateData },
			whereCondition: {
				state: workload.state,
				specGeneration: workload.specGeneration,
				machineId: workload.machineId,
			},
			runtimeIntent,
		});
	}
}
