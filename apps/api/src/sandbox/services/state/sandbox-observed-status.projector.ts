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
import { FundingNoticeKind } from '../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../billing/events/funding-notice.event';
import { truncateErrorMessage } from '../../../common/utils/error/truncate-error-message.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { recordOperationDuration } from '../../../infra/logging/utils/operation-observability.util';
import { MACHINE_OBSERVED_STATUS_LIMITS } from '../../../machine/constants/machine-desired-state.constants';
import type { SandboxObservedStatus } from '../../../machine/dto/contract/sandbox-observed-status.dto';
import { consecutiveConvergenceFailures } from '../../../machine/queries/sandbox-convergence-failure.query';
import {
	type SandboxRuntimeIntent,
	STOPPED_RUNTIME_INTENT,
} from '../../../machine/utils/desired-state/sandbox-runtime-intent.util';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { NOTICE_COOLDOWN_SECONDS } from '../../../notification/constants/notice.constants';
import {
	cooldownNoticeKey,
	enqueueFundingNotice,
} from '../../../notification/utils/notice-outbox.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { SandboxEvents } from '../../constants/sandbox-events.constants';
import {
	MACHINE_EXCLUDING_START_ERROR_CODES,
	OBSERVED_TRANSITION,
	type ObservedTransition,
	RESIZE_FAILED_DEFAULT_REASON,
	TIMED_OUT_START_ATTEMPTS,
} from '../../constants/sandbox-state-machine.constants';
import { FORCED_STOP } from '../../constants/sandbox-stop.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxRuntimeState } from '../../enums/sandbox-runtime-state.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { SandboxStartedEvent } from '../../events/sandbox-started.event';
import { SandboxStoppedEvent } from '../../events/sandbox-stopped.event';
import { SandboxRepository } from '../../repositories/sandbox.repository';
import { createRelocatable } from '../../utils/runtime/create-relocation.util';
import { runtimeConvergenceErrorReason } from '../../utils/runtime/runtime-convergence.util';
import {
	CLEARED_TERMINATION,
	crashedTermination,
	isUnexpectedTermination,
	terminationFields,
} from '../../utils/state/sandbox-termination.util';
import { SandboxStateMachine } from '../../values/sandbox-state-machine.value';
import { SandboxStartWaitService } from '../lifecycle/sandbox-start-wait.service';
import { SandboxNetworkControlService } from '../sandbox/sandbox-network-control.service';

const RESETTABLE_BACKUP_STATES: ReadonlySet<BackupState> = new Set([
	BackupState.ERROR,
	BackupState.COMPLETED,
]);

interface ProjectionContext {
	sandbox: Sandbox;
	status: SandboxObservedStatus;
}

type TransitionHandler = (context: ProjectionContext) => Promise<Sandbox>;

function machineFailedStart({ result }: SandboxObservedStatus): boolean {
	return result
		? MACHINE_EXCLUDING_START_ERROR_CODES.has(result.errorCode)
		: false;
}

@Injectable()
export class SandboxObservedStatusProjector {
	private readonly logger = new Logger(SandboxObservedStatusProjector.name);
	private readonly handlers: Readonly<
		Record<
			Exclude<ObservedTransition, typeof OBSERVED_TRANSITION.NONE>,
			TransitionHandler
		>
	> = {
		[OBSERVED_TRANSITION.STARTED]: (context) => this.started(context),
		[OBSERVED_TRANSITION.STOPPED]: ({ sandbox, status }) =>
			this.apply(sandbox, {
				state: SandboxState.STOPPED,
				errorReason: null,
				...terminationFields(status.termination),
				...Sandbox.getBackupStateUpdate(BackupState.NONE),
			}),
		[OBSERVED_TRANSITION.MIGRATED]: ({ sandbox }) =>
			this.apply(sandbox, {
				state: SandboxState.STOPPED,
				errorReason: null,
				prevMachineId: null,
			}),
		[OBSERVED_TRANSITION.RESIZED]: (context) => this.resized(context),
		[OBSERVED_TRANSITION.RECOVERED]: (context) => this.recovered(context),
		[OBSERVED_TRANSITION.PAUSED]: ({ sandbox }) =>
			this.apply(sandbox, { state: SandboxState.PAUSED, errorReason: null }),
		[OBSERVED_TRANSITION.HELD_FOR_PAYMENT]: (context) =>
			this.heldForPayment(context),
		[OBSERVED_TRANSITION.DESTROYED]: ({ sandbox }) =>
			this.apply(sandbox, {
				state: SandboxState.DESTROYED,
				errorReason: null,
			}),
		[OBSERVED_TRANSITION.ARCHIVED]: ({ sandbox }) =>
			this.apply(sandbox, {
				state: SandboxState.ARCHIVED,
				machineId: null,
				errorReason: null,
				recoverable: false,
			}),
		[OBSERVED_TRANSITION.STOPPED_UNEXPECTEDLY]: (context) =>
			this.stoppedUnexpectedly(context),
		[OBSERVED_TRANSITION.FAILED]: (context) =>
			this.apply(context.sandbox, this.failure(context)),
		[OBSERVED_TRANSITION.CREATE_FAILED]: (context) =>
			this.apply(context.sandbox, {
				...this.failure(context),
				machineId: null,
			}),
		[OBSERVED_TRANSITION.START_RETRY]: (context) => this.retryStart(context),
		[OBSERVED_TRANSITION.MIGRATION_FAILED]: ({ sandbox }) =>
			this.apply(sandbox, {
				state: SandboxState.STOPPED,
				machineId: null,
				prevMachineId: null,
			}),
		[OBSERVED_TRANSITION.RESIZE_FAILED]: ({ sandbox, status }) =>
			this.apply(sandbox, {
				state: SandboxState.STOPPED,
				errorReason: truncateErrorMessage(
					status.errorReason ?? RESIZE_FAILED_DEFAULT_REASON,
					MACHINE_OBSERVED_STATUS_LIMITS.maximumErrorReasonLength
				),
			}),
		[OBSERVED_TRANSITION.RECOVERY_FAILED]: (context) =>
			this.apply(context.sandbox, this.failure(context)),
	};

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxRepository: SandboxRepository,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly networkControls: SandboxNetworkControlService,
		private readonly startWaits: SandboxStartWaitService
	) {}

	async project(status: SandboxObservedStatus): Promise<ObservedTransition> {
		const sandbox = await this.entityManager.findOne(
			Sandbox,
			{ id: status.sandboxId },
			{ populate: ['runtimeSpec', 'runtimeDirectives'], refresh: true }
		);
		if (!sandbox) return OBSERVED_TRANSITION.NONE;
		const transition = new SandboxStateMachine({
			state: sandbox.state,
			desiredState: sandbox.desiredState,
			specGeneration: sandbox.specGeneration,
			runtimeLifecycle: sandbox.runtimeLifecycle,
			backupState: sandbox.backupState,
			pausedForPayment: sandbox.pausedForPayment,
			recoveryRequested: sandbox.runtimeDirectives?.recovery !== undefined,
			createRelocatable: createRelocatable(sandbox),
		}).transitionFor(status);
		if (transition === OBSERVED_TRANSITION.NONE) return transition;
		this.logger.debug(
			`Sandbox ${sandbox.id} observed ${status.state} at generation ${status.observedSpecGeneration}: ${transition}`
		);
		await this.handlers[transition]({ sandbox, status });
		return transition;
	}

	private async started({
		sandbox,
		status,
	}: ProjectionContext): Promise<Sandbox> {
		const started = await this.apply(sandbox, {
			state: SandboxState.STARTED,
			errorReason: null,
			...CLEARED_TERMINATION,
			recoverable: false,
			prevMachineId: null,
			startWaitUntil: null,
			...(status.daemonVersion && { daemonVersion: status.daemonVersion }),
			...this.backupReset(sandbox),
		});
		if (sandbox.state === SandboxState.CREATING) {
			recordOperationDuration(
				'sandbox.await_started',
				Math.max(0, millisecondsBetween(sandbox.createdAt, started.updatedAt)),
				{ 'sandbox.lifecycle': 'create' }
			);
		}
		return started.abuseHold
			? this.stopHeld(started)
			: this.networkControls.converge(started);
	}

	private async stopHeld(sandbox: Sandbox): Promise<Sandbox> {
		const stopped = await this.apply(sandbox, {
			desiredState: SandboxDesiredState.STOPPED,
			pending: true,
		});
		this.committedEvents.publish(
			SandboxEvents.STOPPED,
			new SandboxStoppedEvent(stopped, FORCED_STOP)
		);
		return stopped;
	}

	private stoppedUnexpectedly({
		sandbox,
		status,
	}: ProjectionContext): Promise<Sandbox> {
		const termination =
			status.termination ?? crashedTermination(status.observedAt);
		const stopped = {
			state: SandboxState.STOPPED,
			...terminationFields(termination),
			errorReason: null,
			recoverable: false,
		};
		if (
			status.restarting &&
			isUnexpectedTermination(termination.reason) &&
			!sandbox.abuseHold &&
			sandbox.desiredState === SandboxDesiredState.STARTED
		) {
			return this.apply(sandbox, stopped);
		}
		return this.apply(
			sandbox,
			{ ...stopped, desiredState: SandboxDesiredState.STOPPED },
			STOPPED_RUNTIME_INTENT
		);
	}

	private async retryStart(context: ProjectionContext): Promise<Sandbox> {
		if (await this.startAttemptsExhausted(context)) {
			return this.handlers[
				context.sandbox.state === SandboxState.CREATING
					? OBSERVED_TRANSITION.CREATE_FAILED
					: OBSERVED_TRANSITION.FAILED
			](context);
		}
		return this.returnToStartOrigin(context);
	}

	private async startAttemptsExhausted({
		sandbox,
		status,
	}: ProjectionContext): Promise<boolean> {
		return (
			status.result?.errorCode === JobErrorCode.DEADLINE_EXCEEDED &&
			(await consecutiveConvergenceFailures(
				this.entityManager,
				sandbox.id,
				JobErrorCode.DEADLINE_EXCEEDED
			)) >= TIMED_OUT_START_ATTEMPTS
		);
	}

	private async returnToStartOrigin(
		context: ProjectionContext
	): Promise<Sandbox> {
		const returned = await this.returnedToStartOrigin(context);
		const { startWaitUntil } = context.sandbox;
		if (startWaitUntil) {
			const now = await databaseNow(this.entityManager);
			if (startWaitUntil <= now) await this.startWaits.settle(returned, now);
		}
		return returned;
	}

	private async returnedToStartOrigin({
		sandbox,
		status,
	}: ProjectionContext): Promise<Sandbox> {
		const startWaitUntil =
			sandbox.startWaitUntil ?? (await this.startWaits.deadline());
		if (sandbox.state === SandboxState.STARTING) {
			return this.apply(
				sandbox,
				{ state: SandboxState.STOPPED, startWaitUntil },
				STOPPED_RUNTIME_INTENT
			);
		}
		return this.apply(
			sandbox,
			sandbox.isBuiltFromDockerfile()
				? { state: SandboxState.PENDING_BUILD, machineId: null }
				: {
						state: SandboxState.PENDING_PLACEMENT,
						machineId: null,
						...(machineFailedStart(status) && {
							prevMachineId: sandbox.machineId,
						}),
						startWaitUntil,
					}
		);
	}

	private resized({ sandbox }: ProjectionContext): Promise<Sandbox> {
		return this.apply(sandbox, {
			...this.requestedResources(sandbox),
			state: SandboxState.STOPPED,
		});
	}

	private async recovered({ sandbox }: ProjectionContext): Promise<Sandbox> {
		const updated = await this.apply(sandbox, {
			state: SandboxState.STOPPED,
			errorReason: null,
			recoverable: false,
			...this.backupReset(sandbox),
		});
		if (updated.desiredState === SandboxDesiredState.STARTED) {
			this.committedEvents.publish(
				SandboxEvents.STARTED,
				new SandboxStartedEvent(updated)
			);
		}
		return updated;
	}

	private heldForPayment({ sandbox }: ProjectionContext): Promise<Sandbox> {
		return this.entityManager.transactional(
			async (manager) => {
				const held = await this.apply(sandbox, {
					state: SandboxState.PAUSED,
					pausedForPayment: true,
					errorReason: null,
					recoverable: false,
				});
				await manager.flush();
				const { paymentHoldLimit } = await manager.findOneOrFail(
					Sandbox,
					{ id: held.id },
					{ fields: ['paymentHoldLimit'], refresh: true }
				);
				const observedAt = await databaseNow(manager);
				const kind = FundingNoticeKind.SANDBOX_PAUSED_FOR_PAYMENT;
				await enqueueFundingNotice(
					manager,
					new FundingNoticeEvent(
						held.organizationId,
						cooldownNoticeKey(
							observedAt,
							NOTICE_COOLDOWN_SECONDS.paymentHold,
							kind,
							held.id,
							...(paymentHoldLimit ? [paymentHoldLimit] : [])
						),
						{
							kind,
							sandboxId: held.id,
							sandboxName: held.name,
							reason: paymentHoldLimit,
						},
						observedAt
					)
				);
				return held;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private failure({ sandbox, status }: ProjectionContext): Partial<Sandbox> {
		return {
			state: SandboxState.ERROR,
			errorReason: truncateErrorMessage(
				runtimeConvergenceErrorReason(
					sandbox.runtimeLifecycle,
					status.state,
					status.errorReason
				),
				MACHINE_OBSERVED_STATUS_LIMITS.maximumErrorReasonLength
			),
			recoverable:
				status.state === SandboxRuntimeState.ERROR && status.recoverable,
		};
	}

	private backupReset(sandbox: Sandbox): Partial<Sandbox> {
		return RESETTABLE_BACKUP_STATES.has(sandbox.backupState)
			? Sandbox.getBackupStateUpdate(BackupState.NONE)
			: {};
	}

	private requestedResources(
		sandbox: Sandbox
	): Pick<Sandbox, 'cpu' | 'mem' | 'disk'> {
		if (!sandbox.runtimeSpec) {
			throw new Error(`Sandbox ${sandbox.id} has no runtime spec`);
		}
		const { resources } = sandbox.runtimeSpec;
		return {
			cpu: resources.cpuQuota,
			mem: resources.memoryQuota,
			disk: resources.storageQuota,
		};
	}

	private apply(
		sandbox: Sandbox,
		updateData: Partial<Sandbox>,
		runtimeIntent?: SandboxRuntimeIntent
	): Promise<Sandbox> {
		return this.sandboxRepository.updateWhere(sandbox.id, {
			updateData: { pausedForPayment: false, ...updateData },
			whereCondition: {
				state: sandbox.state,
				specGeneration: sandbox.specGeneration,
				machineId: sandbox.machineId,
			},
			runtimeIntent,
		});
	}
}
