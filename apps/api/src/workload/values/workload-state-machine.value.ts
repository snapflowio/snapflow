/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadObservedStatus } from '../../machine/dto/contract/workload-observed-status.dto';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	CONVERGED_RUNTIME_STATE,
	FAILURE_ABSORBING_STATES,
	INTERRUPTED_OPERATION_FAILURE,
	OBSERVED_START_RESUMABLE_STATES,
	OBSERVED_TRANSITION,
	type ObservedTransition,
	PAYMENT_HOLDABLE_STATES,
	PAYMENT_RESUMABLE_STATES,
	PENDING_RUNTIME_STATES,
	RUNNING_LIFECYCLES,
	START_RETRY_ERROR_CODES,
	START_RETRY_STATES,
	STARTING_STATES,
	STOPPED_CONVERGENCE_TRANSITION,
	UNEXPECTED_STOP_IGNORED_STATES,
} from '../constants/workload-state-machine.constants';
import type { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadLifecycle } from '../enums/workload-lifecycle.enum';
import { WorkloadRuntimeState } from '../enums/workload-runtime-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import { heldForPayment } from '../utils/runtime/runtime-convergence.util';
import {
	backupPredatesStop,
	type StoppedDiskFields,
} from '../utils/state/stopped-disk-backup.util';

type ObservedWorkload = StoppedDiskFields &
	Pick<Workload, 'specGeneration' | 'runtimeLifecycle' | 'pausedForPayment'> & {
		recoveryRequested: boolean;
		createRelocatable: boolean;
	};

type Observation = Pick<
	WorkloadObservedStatus,
	'state' | 'observedSpecGeneration' | 'paymentHeld' | 'result' | 'termination'
>;

export class WorkloadStateMachine {
	private readonly convergedTransitions: Readonly<
		Record<WorkloadLifecycle, (observation: Observation) => ObservedTransition>
	> = {
		[WorkloadLifecycle.STARTED]: () => this.started(),
		[WorkloadLifecycle.STOPPED]: (observation) => this.stopped(observation),
		[WorkloadLifecycle.PAUSED]: () => this.paused(),
		[WorkloadLifecycle.DESTROYED]: () => this.removed(),
	};

	constructor(private readonly workload: ObservedWorkload) {}

	transitionFor(observation: Observation): ObservedTransition {
		const lifecycle = this.workload.runtimeLifecycle;
		if (
			lifecycle === null ||
			observation.observedSpecGeneration !== this.workload.specGeneration ||
			PENDING_RUNTIME_STATES.has(observation.state)
		) {
			return OBSERVED_TRANSITION.NONE;
		}
		if (observation.state === WorkloadRuntimeState.ERROR) {
			return this.retriesStart(observation)
				? OBSERVED_TRANSITION.START_RETRY
				: this.failed(lifecycle);
		}
		if (observation.state === WorkloadRuntimeState.MISSING) {
			return lifecycle === WorkloadLifecycle.DESTROYED
				? this.removed()
				: this.failed(lifecycle);
		}
		if (observation.state === CONVERGED_RUNTIME_STATE[lifecycle]) {
			return this.convergedTransitions[lifecycle](observation);
		}
		if (heldForPayment(lifecycle, observation)) {
			return this.paymentHold();
		}
		if (
			observation.state === WorkloadRuntimeState.STOPPED &&
			RUNNING_LIFECYCLES.has(lifecycle)
		) {
			return UNEXPECTED_STOP_IGNORED_STATES.has(this.workload.state)
				? OBSERVED_TRANSITION.NONE
				: OBSERVED_TRANSITION.STOPPED_UNEXPECTEDLY;
		}
		return this.failed(lifecycle);
	}

	private retriesStart({ result }: Observation): boolean {
		return (
			result?.retryable === true &&
			START_RETRY_ERROR_CODES.has(result.errorCode) &&
			this.workload.desiredState === WorkloadDesiredState.STARTED &&
			START_RETRY_STATES.has(this.workload.state) &&
			(this.workload.state !== WorkloadState.CREATING ||
				this.workload.createRelocatable)
		);
	}

	private started(): ObservedTransition {
		if (
			STARTING_STATES.has(this.workload.state) ||
			(this.workload.state === WorkloadState.PAUSED &&
				this.workload.pausedForPayment)
		) {
			return OBSERVED_TRANSITION.STARTED;
		}
		return OBSERVED_START_RESUMABLE_STATES.has(this.workload.state) &&
			this.workload.desiredState === WorkloadDesiredState.STARTED
			? OBSERVED_TRANSITION.STARTED
			: OBSERVED_TRANSITION.NONE;
	}

	private stopped({ termination }: Observation): ObservedTransition {
		const transition = this.stoppedTransition();
		return transition === OBSERVED_TRANSITION.NONE &&
			backupPredatesStop(
				this.workload,
				termination ? new Date(termination.at) : null
			)
			? OBSERVED_TRANSITION.BACKUP_OUTDATED
			: transition;
	}

	private stoppedTransition(): ObservedTransition {
		if (this.workload.state === WorkloadState.ERROR) {
			if (this.workload.recoveryRequested) return OBSERVED_TRANSITION.RECOVERED;
			return this.workload.desiredState === WorkloadDesiredState.STOPPED
				? OBSERVED_TRANSITION.STOPPED
				: OBSERVED_TRANSITION.NONE;
		}
		return (
			STOPPED_CONVERGENCE_TRANSITION[this.workload.state] ??
			OBSERVED_TRANSITION.NONE
		);
	}

	private paused(): ObservedTransition {
		return this.workload.state === WorkloadState.PAUSING
			? OBSERVED_TRANSITION.PAUSED
			: OBSERVED_TRANSITION.NONE;
	}

	private paymentHold(): ObservedTransition {
		const holdable =
			PAYMENT_HOLDABLE_STATES.has(this.workload.state) ||
			(PAYMENT_RESUMABLE_STATES.has(this.workload.state) &&
				this.workload.desiredState === WorkloadDesiredState.STARTED);
		return holdable
			? OBSERVED_TRANSITION.HELD_FOR_PAYMENT
			: OBSERVED_TRANSITION.NONE;
	}

	private removed(): ObservedTransition {
		if (this.workload.desiredState === WorkloadDesiredState.DESTROYED) {
			return this.workload.state === WorkloadState.DESTROYED
				? OBSERVED_TRANSITION.NONE
				: OBSERVED_TRANSITION.DESTROYED;
		}
		return this.workload.desiredState === WorkloadDesiredState.ARCHIVED &&
			this.workload.backupState === BackupState.COMPLETED &&
			this.workload.state !== WorkloadState.ARCHIVED
			? OBSERVED_TRANSITION.ARCHIVED
			: OBSERVED_TRANSITION.NONE;
	}

	private failed(lifecycle: WorkloadLifecycle): ObservedTransition {
		if (
			lifecycle === WorkloadLifecycle.DESTROYED &&
			this.removed() === OBSERVED_TRANSITION.ARCHIVED
		) {
			return OBSERVED_TRANSITION.ARCHIVED;
		}
		if (this.workload.state === WorkloadState.RESTORING) {
			return this.workload.desiredState === WorkloadDesiredState.STOPPED
				? OBSERVED_TRANSITION.MIGRATION_FAILED
				: OBSERVED_TRANSITION.CREATE_FAILED;
		}
		const interrupted = INTERRUPTED_OPERATION_FAILURE[this.workload.state];
		if (interrupted) return interrupted;
		if (
			this.workload.state === WorkloadState.ERROR &&
			this.workload.recoveryRequested
		) {
			return OBSERVED_TRANSITION.RECOVERY_FAILED;
		}
		return FAILURE_ABSORBING_STATES.has(this.workload.state)
			? OBSERVED_TRANSITION.NONE
			: OBSERVED_TRANSITION.FAILED;
	}
}
