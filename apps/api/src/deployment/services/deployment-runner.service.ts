/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	type BeforeApplicationShutdown,
	Injectable,
	Logger,
	type OnModuleDestroy,
} from '@nestjs/common';
import {
	DeploymentStatus,
	type FinishedDeploymentStatus,
} from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { ApiKeyBudgetService } from '../../billing/services/api-key-budget.service';
import { WorkInterruptedError } from '../../common/exceptions/work-interrupted.exception';
import { isTransientInfrastructureError } from '../../common/utils/error/classify-exception.util';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { JobService } from '../../machine-job/services/job.service';
import {
	DEPLOYMENT_ATTEMPTS_EXHAUSTED_REASON,
	DEPLOYMENT_HANDED_OVER_LINE,
	DEPLOYMENT_HEARTBEAT_MILLISECONDS,
	DEPLOYMENT_INITIALIZING_LINE,
	DEPLOYMENT_KILLED_REASON,
	DEPLOYMENT_LEASE_LOST_REASON,
	DEPLOYMENT_MAXIMUM_ATTEMPTS,
	DEPLOYMENT_RUNNER_MAXIMUM_IN_FLIGHT,
	DEPLOYMENT_SHUTDOWN_REASON,
	DEPLOYMENT_TAKEN_OVER_LINE,
} from '../constants/deployment.constants';
import { Deployment } from '../entities/deployment.entity';
import { claimableDeployment } from '../queries/deployment-claim.query';
import {
	lapsedDeploymentId,
	releaseDeploymentLease,
	renewDeploymentLease,
} from '../queries/deployment-lease.query';
import {
	deploymentErrorMessage,
	isPlatformFailure,
} from '../utils/deployment-error.util';
import { deploymentFailureLines } from '../utils/deployment-log.util';
import { lockDeploymentQueue } from '../utils/deployment-queue-lock.util';
import {
	DeploymentContextFactory,
	type DeploymentRunSignals,
} from './deployment-context.factory';
import { DeploymentLogService } from './deployment-log.service';
import { DeploymentStepRegistry } from './deployment-step-registry.service';
import { DeploymentTransitionService } from './deployment-transition.service';

interface DeploymentClaim {
	deployment: Deployment;
	takenOver: boolean;
}

interface DeploymentControl extends DeploymentRunSignals {
	stop(reason: Error): void;
	interrupt(reason: string): void;
}

@Injectable()
export class DeploymentRunnerService
	implements OnModuleDestroy, BeforeApplicationShutdown
{
	private readonly logger = new Logger(DeploymentRunnerService.name);
	private readonly leaseOwner = randomUUID();
	private readonly runs = new Map<string, Promise<void>>();
	private readonly shutdown = new AbortController();

	constructor(
		private readonly entityManager: EntityManager,
		private readonly transitions: DeploymentTransitionService,
		private readonly registry: DeploymentStepRegistry,
		private readonly contexts: DeploymentContextFactory,
		private readonly logs: DeploymentLogService,
		private readonly jobs: JobService,
		private readonly budgets: ApiKeyBudgetService
	) {}

	async dispatch(): Promise<void> {
		while (
			!this.shutdown.signal.aborted &&
			this.runs.size < DEPLOYMENT_RUNNER_MAXIMUM_IN_FLIGHT
		) {
			const claim = (await this.claimLapsed()) ?? (await this.claimQueued());
			if (!claim) return;
			this.track(claim);
		}
	}

	onModuleDestroy(): void {
		this.shutdown.abort(new WorkInterruptedError(DEPLOYMENT_SHUTDOWN_REASON));
	}

	async beforeApplicationShutdown(): Promise<void> {
		await Promise.all(this.runs.values());
	}

	private async claimLapsed(): Promise<DeploymentClaim | null> {
		const lapsed = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const deploymentId = await lapsedDeploymentId(manager, [
					...this.runs.keys(),
				]);
				if (!deploymentId) return null;
				const deployment = await manager.findOneOrFail(Deployment, {
					id: deploymentId,
				});
				if (deployment.attempts < DEPLOYMENT_MAXIMUM_ATTEMPTS) {
					await this.transitions.takeOver(manager, deployment, this.leaseOwner);
					return { deployment, takenOver: true };
				}
				if (deployment.machineJobId) {
					await this.jobs.cancel(
						manager,
						deployment.machineJobId,
						DEPLOYMENT_ATTEMPTS_EXHAUSTED_REASON
					);
				}
				await this.transitions.finish(
					manager,
					deployment,
					DeploymentStatus.ERROR,
					DEPLOYMENT_ATTEMPTS_EXHAUSTED_REASON
				);
				return { deployment, takenOver: false };
			});
		if (!lapsed || lapsed.takenOver) return lapsed;
		await this.logs.append(
			lapsed.deployment,
			deploymentFailureLines(DEPLOYMENT_ATTEMPTS_EXHAUSTED_REASON)
		);
		return null;
	}

	private claimQueued(): Promise<DeploymentClaim | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			await lockDeploymentQueue(manager);
			const claimable = await claimableDeployment(manager);
			if (!claimable) return null;
			const deployment = await manager.findOneOrFail(Deployment, {
				id: claimable.id,
			});
			deployment.machineId = claimable.machineId ?? deployment.machineId;
			await this.transitions.start(manager, deployment, this.leaseOwner);
			return { deployment, takenOver: false };
		});
	}

	private track(claim: DeploymentClaim): void {
		const { id } = claim.deployment;
		this.runs.set(
			id,
			this.run(claim).finally(() => this.runs.delete(id))
		);
	}

	private control(): DeploymentControl {
		const stopped = new AbortController();
		const interrupted = new AbortController();
		const interruption = AbortSignal.any([
			this.shutdown.signal,
			interrupted.signal,
		]);
		return {
			interruption,
			signal: AbortSignal.any([stopped.signal, interruption]),
			stop: (reason) => stopped.abort(reason),
			interrupt: (reason) =>
				interrupted.abort(new WorkInterruptedError(reason)),
		};
	}

	private async run(claim: DeploymentClaim): Promise<void> {
		const { deployment } = claim;
		const control = this.control();
		const heartbeat = setInterval(() => {
			void this.heartbeat(deployment.id, control);
		}, DEPLOYMENT_HEARTBEAT_MILLISECONDS);
		try {
			await this.execute(claim, control);
			await this.finish(deployment.id, DeploymentStatus.DONE, null);
		} catch (error) {
			if (
				error instanceof WorkInterruptedError ||
				control.interruption.aborted
			) {
				await this.handOver(deployment);
			} else if (isTransientInfrastructureError(error)) {
				this.logger.warn(
					`Deployment ${deployment.id} stopped because the database or Redis did not answer. A worker continues it once its lease lapses: ${errorMessage(error)}`
				);
			} else {
				await this.fail(deployment, control.signal, error);
			}
		} finally {
			clearInterval(heartbeat);
		}
	}

	private async execute(
		{ deployment, takenOver }: DeploymentClaim,
		signals: DeploymentRunSignals
	): Promise<void> {
		await this.logs.append(deployment, [
			takenOver ? DEPLOYMENT_TAKEN_OVER_LINE : DEPLOYMENT_INITIALIZING_LINE,
		]);
		if (!takenOver) await this.assertWithinKeyBudget(deployment);
		const handler = await this.registry.resolve(
			this.entityManager.fork(),
			deployment
		);
		await handler.run(this.contexts.create(deployment, signals));
	}

	private async assertWithinKeyBudget({
		apiKeyId,
		serviceId,
		previewDeploymentId,
	}: Deployment): Promise<void> {
		const ownerId = serviceId ?? previewDeploymentId;
		if (!apiKeyId || !ownerId) return;
		await this.entityManager
			.fork()
			.transactional((manager) =>
				this.budgets.assertCanDeploy(manager, apiKeyId, ownerId)
			);
	}

	private async handOver(deployment: Deployment): Promise<void> {
		try {
			const released = await releaseDeploymentLease(
				this.entityManager.fork(),
				deployment.id,
				this.leaseOwner
			);
			if (released) {
				await this.logs.append(deployment, [DEPLOYMENT_HANDED_OVER_LINE]);
			}
		} catch (error) {
			this.logger.error(
				`Could not hand over deployment ${deployment.id}. Another worker takes it over once its lease lapses: ${errorMessage(error)}`,
				errorStack(error)
			);
		}
	}

	private async fail(
		deployment: Deployment,
		signal: AbortSignal,
		error: unknown
	): Promise<void> {
		const cause: unknown = signal.aborted ? signal.reason : error;
		const message = deploymentErrorMessage(cause);
		try {
			if (
				!(await this.finish(deployment.id, DeploymentStatus.ERROR, message))
			) {
				return;
			}
			if (isPlatformFailure(cause)) {
				this.logger.error(
					`Deployment ${deployment.id} failed because of the platform: ${errorMessage(cause)}`,
					errorStack(cause)
				);
			}
			await this.logs.append(deployment, deploymentFailureLines(message));
		} catch (failure) {
			this.logger.error(
				`Deployment ${deployment.id} failed with "${errorMessage(cause)}" and could not be marked ${DeploymentStatus.ERROR}: ${errorMessage(failure)}`,
				errorStack(failure)
			);
		}
	}

	private finish(
		deploymentId: string,
		status: FinishedDeploymentStatus,
		message: string | null
	): Promise<boolean> {
		return this.entityManager.fork().transactional(async (manager) => {
			const deployment = await manager.findOne(
				Deployment,
				{
					id: deploymentId,
					status: DeploymentStatus.RUNNING,
					leaseOwner: this.leaseOwner,
				},
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!deployment) return false;
			await this.transitions.finish(manager, deployment, status, message);
			return true;
		});
	}

	private async heartbeat(
		deploymentId: string,
		control: DeploymentControl
	): Promise<void> {
		const manager = this.entityManager.fork();
		try {
			if (await renewDeploymentLease(manager, deploymentId, this.leaseOwner)) {
				return;
			}
			const running = await manager.count(Deployment, {
				id: deploymentId,
				status: DeploymentStatus.RUNNING,
			});
			if (running > 0) control.interrupt(DEPLOYMENT_LEASE_LOST_REASON);
			else control.stop(new Error(DEPLOYMENT_KILLED_REASON));
		} catch (error) {
			this.logger.warn(
				`Could not renew the lease of deployment ${deploymentId}: ${errorMessage(error)}`
			);
		}
	}
}
