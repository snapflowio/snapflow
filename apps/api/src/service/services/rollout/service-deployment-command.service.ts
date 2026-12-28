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
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { DEPLOYMENT_COMMAND_LIMITS } from '@snapflow/schemas/service/constants/deployment-command.constants';
import { pollUntil } from '../../../common/utils/concurrency/poll-until.util';
import { DeploymentCommand } from '../../../deployment/entities/deployment-command.entity';
import { DeploymentCommandOutcome } from '../../../deployment/enums/deployment-command-outcome.enum';
import { DeploymentCommandPhase } from '../../../deployment/enums/deployment-command-phase.enum';
import type { DeploymentStepContext } from '../../../deployment/types/deployment-handler.types';
import { deploymentErrorMessage } from '../../../deployment/utils/deployment-error.util';
import { isDeploymentResumable } from '../../../deployment/utils/deployment-resumption.util';
import type { Job } from '../../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import { JobSettlementService } from '../../../machine-job/services/job-settlement.service';
import { ContainerState } from '../../../workload/enums/container-state.enum';
import { WorkloadCommandService } from '../../../workload/services/runtime/workload-command.service';
import { WorkloadContainerService } from '../../../workload/services/runtime/workload-container.service';
import {
	DEPLOYMENT_COMMAND_ABANDONED_REASON,
	DEPLOYMENT_COMMAND_FAILURE,
	DEPLOYMENT_COMMAND_GRACE_SECONDS,
	DEPLOYMENT_COMMAND_LOG,
	DEPLOYMENT_COMMAND_NAME,
	DEPLOYMENT_COMMAND_SHELL,
} from '../../constants/deployment-command.constants';
import { SERVICE_ROLLOUT_POLL_MILLISECONDS } from '../../constants/service.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import { readinessTimeoutSeconds } from '../../utils/readiness/readiness-timeout.util';
import { ServiceReadinessService } from '../runtime/service-readiness.service';

export interface DeploymentCommandRequest {
	deploymentId: string;
	phase: DeploymentCommandPhase;
	command: string;
	release: ServiceRelease;
	workloadId: string;
	signal: AbortSignal;
	interruption: AbortSignal;
	log(lines: readonly string[]): Promise<void>;
	assertHeld?(manager: EntityManager): Promise<void>;
}

export interface PostDeployRequest {
	release: ServiceRelease;
	workloadId: string | undefined;
	assertHeld?(manager: EntityManager): Promise<void>;
}

interface DeploymentCommandResult {
	outcome: DeploymentCommandOutcome;
	failure: string | null;
}

@Injectable()
export class ServiceDeploymentCommandService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly readiness: ServiceReadinessService,
		private readonly containers: WorkloadContainerService,
		private readonly commands: WorkloadCommandService,
		private readonly jobs: JobSettlementService
	) {}

	async runPostDeploy(
		context: DeploymentStepContext,
		{ release, workloadId, assertHeld }: PostDeployRequest
	): Promise<void> {
		const { deployment, signal, interruption } = context;
		const { postDeploy } = release.commands;
		if (!postDeploy) return;
		const phase = DeploymentCommandPhase.POST_DEPLOY;
		let failure: string | null;
		try {
			failure = workloadId
				? await this.run({
						deploymentId: deployment.id,
						phase,
						command: postDeploy,
						release,
						workloadId,
						signal,
						interruption,
						log: (lines) => context.log(lines),
						assertHeld,
					})
				: DEPLOYMENT_COMMAND_FAILURE.noReplica(DEPLOYMENT_COMMAND_NAME[phase]);
		} catch (error) {
			if (signal.aborted || isDeploymentResumable(error, interruption)) {
				throw error;
			}
			failure = deploymentErrorMessage(error);
		}
		if (failure !== null) {
			await context.log([failure, DEPLOYMENT_COMMAND_LOG.postDeployIgnored]);
		}
	}

	async run(request: DeploymentCommandRequest): Promise<string | null> {
		const { deploymentId, phase, log } = request;
		const name = DEPLOYMENT_COMMAND_NAME[phase];
		const recorded = await this.entityManager
			.fork()
			.findOne(DeploymentCommand, { deploymentId, phase });
		if (recorded?.outcome) {
			if (recorded.outcome === DeploymentCommandOutcome.SUCCEEDED) {
				await log([DEPLOYMENT_COMMAND_LOG.alreadySucceeded(name)]);
			}
			return recorded.failure;
		}
		if (recorded) await log([DEPLOYMENT_COMMAND_LOG.reattached(name)]);
		const { failure } = await this.settle(
			request,
			recorded ?? (await this.start(request))
		);
		if (failure === null) await log([DEPLOYMENT_COMMAND_LOG.succeeded(name)]);
		return failure;
	}

	private async start(
		request: DeploymentCommandRequest
	): Promise<DeploymentCommand> {
		const { deploymentId, phase, command, release, workloadId, log } = request;
		const name = DEPLOYMENT_COMMAND_NAME[phase];
		const [{ name: container }] = release.pod.spec.containers;
		await log([DEPLOYMENT_COMMAND_LOG.waitingStarted(name)]);
		await this.waitRunning(
			workloadId,
			container,
			readinessTimeoutSeconds(release.pod),
			request.signal
		);
		await log([DEPLOYMENT_COMMAND_LOG.started(name)]);
		return this.entityManager.fork().transactional(async (manager) => {
			await request.assertHeld?.(manager);
			const job = await this.commands.run(
				workloadId,
				{
					container,
					command: [...DEPLOYMENT_COMMAND_SHELL, command],
					env: release.env,
					timeoutSeconds: DEPLOYMENT_COMMAND_LIMITS.TIMEOUT_SECONDS,
				},
				{ manager }
			);
			return manager.create(DeploymentCommand, {
				deploymentId,
				phase,
				machineJobId: job.id,
				startedAt: new Date(),
			});
		});
	}

	private async waitRunning(
		workloadId: string,
		container: string,
		timeoutSeconds: number,
		signal: AbortSignal
	): Promise<void> {
		await this.readiness.awaitStarted([workloadId], timeoutSeconds, signal);
		const running = await pollUntil(
			async () => {
				const statuses = await this.containers.statuses([workloadId]);
				return (
					statuses
						.get(workloadId)
						?.some(
							({ name, state }) =>
								name === container && state === ContainerState.RUNNING
						) || null
				);
			},
			{
				timeoutMilliseconds: timeoutSeconds * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: SERVICE_ROLLOUT_POLL_MILLISECONDS,
				signal,
			}
		);
		if (!running) throw SERVICE_ERRORS.readinessTimeout(timeoutSeconds);
	}

	private async settle(
		{ phase, signal, interruption }: DeploymentCommandRequest,
		{ id, machineJobId, startedAt }: DeploymentCommand
	): Promise<DeploymentCommandResult> {
		const elapsedSeconds =
			(Date.now() - startedAt.getTime()) / MILLISECONDS_PER_SECOND;
		const job = await this.jobs.settle(machineJobId, {
			timeoutSeconds:
				Math.max(
					DEPLOYMENT_COMMAND_LIMITS.TIMEOUT_SECONDS - elapsedSeconds,
					0
				) + DEPLOYMENT_COMMAND_GRACE_SECONDS,
			abandonReason: DEPLOYMENT_COMMAND_ABANDONED_REASON,
			signal,
			interruption,
		});
		const result = commandResult(DEPLOYMENT_COMMAND_NAME[phase], job);
		await this.entityManager
			.fork()
			.nativeUpdate(
				DeploymentCommand,
				{ id },
				{ ...result, finishedAt: new Date() }
			);
		return result;
	}
}

function commandResult(name: string, job: Job | null): DeploymentCommandResult {
	if (job?.status === JobStatus.COMPLETED) {
		return { outcome: DeploymentCommandOutcome.SUCCEEDED, failure: null };
	}
	const exitCode = job?.resultMetadata?.runCommand?.exitCode;
	if (exitCode !== undefined) {
		return {
			outcome: DeploymentCommandOutcome.FAILED,
			failure: DEPLOYMENT_COMMAND_FAILURE.failed(name, exitCode),
		};
	}
	if (job?.executionResult?.errorCode === JobErrorCode.COMMAND_TIMED_OUT) {
		return {
			outcome: DeploymentCommandOutcome.TIMED_OUT,
			failure: DEPLOYMENT_COMMAND_FAILURE.timedOut(name),
		};
	}
	return {
		outcome: DeploymentCommandOutcome.UNKNOWN,
		failure: DEPLOYMENT_COMMAND_FAILURE.unknown(
			name,
			job?.errorMessage || DEPLOYMENT_COMMAND_FAILURE.noResult
		),
	};
}
