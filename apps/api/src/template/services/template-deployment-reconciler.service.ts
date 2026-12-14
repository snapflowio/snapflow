/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { errorMessage } from '../../common/utils/error/error.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import { TEMPLATE_DEPLOYMENT_RECONCILE } from '../constants/template-deployment.constants';
import { TemplateDeployment } from '../entities/template-deployment.entity';
import { TEMPLATE_OPERATION_KIND } from '../enums/template-deployment-operation.enum';
import {
	TEMPLATE_DEPLOYMENT_PHASE,
	type TemplateDeploymentPhase,
} from '../enums/template-deployment-phase.enum';
import {
	findTemplateDeploymentIdOfSandbox,
	findTemplateDeploymentIdsAfter,
	type TemplateDeploymentUpdate,
	updateTemplateDeployment,
} from '../queries/template-deployment.query';
import {
	deriveTemplateDeploymentPhase,
	needsExternalProbe,
} from '../utils/template-deployment-phase.util';
import { TemplateDeletionRunnerService } from './template-deletion-runner.service';
import { TemplateDeploymentContextService } from './template-deployment-context.service';
import { TemplateDeploymentViewService } from './template-deployment-view.service';
import { TemplateExternalProbeService } from './template-external-probe.service';
import { TemplateOperationRunnerService } from './template-operation-runner.service';

const FAILED_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TEMPLATE_DEPLOYMENT_PHASE.FAILED,
	TEMPLATE_DEPLOYMENT_PHASE.RESPEC_FAILED,
]);

const PROBED_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TEMPLATE_DEPLOYMENT_PHASE.READY,
	TEMPLATE_DEPLOYMENT_PHASE.UNREACHABLE,
]);

@Injectable()
export class TemplateDeploymentReconcilerService {
	private readonly logger = new Logger(
		TemplateDeploymentReconcilerService.name
	);
	private sweepCursor: string | null = null;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: RedisLockProvider,
		private readonly sandboxes: SandboxService,
		private readonly views: TemplateDeploymentViewService,
		private readonly context: TemplateDeploymentContextService,
		private readonly probes: TemplateExternalProbeService,
		private readonly operations: TemplateOperationRunnerService,
		private readonly deletions: TemplateDeletionRunnerService
	) {}

	@IsolatedEntityManagerContext()
	async sweep(): Promise<void> {
		const limit = TEMPLATE_DEPLOYMENT_RECONCILE.sweepBatchSize;
		let ids = await findTemplateDeploymentIdsAfter(
			this.entityManager,
			this.sweepCursor,
			limit
		);
		if (ids.length === 0 && this.sweepCursor !== null) {
			ids = await findTemplateDeploymentIdsAfter(
				this.entityManager,
				null,
				limit
			);
		}
		this.sweepCursor = ids.length < limit ? null : (ids.at(-1) ?? null);
		for (const id of ids) {
			await this.reconcileLogged(id);
		}
	}

	@IsolatedEntityManagerContext()
	async reconcileSandbox(sandboxId: string): Promise<void> {
		try {
			const deploymentId = await findTemplateDeploymentIdOfSandbox(
				this.entityManager,
				sandboxId
			);
			if (deploymentId) await this.reconcileLogged(deploymentId);
		} catch (error) {
			this.logger.error(
				`Could not find the template deployment of sandbox ${sandboxId}: ${errorMessage(error)}`
			);
		}
	}

	@IsolatedEntityManagerContext()
	async reconcileDeployment(deploymentId: string): Promise<void> {
		await this.reconcileLogged(deploymentId);
	}

	private async reconcileLogged(deploymentId: string): Promise<void> {
		try {
			await this.locks.runExclusive(
				`${TEMPLATE_DEPLOYMENT_RECONCILE.lockKeyPrefix}${deploymentId}`,
				TEMPLATE_DEPLOYMENT_RECONCILE.lockTtlSeconds,
				() => this.reconcile(deploymentId)
			);
		} catch (error) {
			this.logger.error(
				`Could not reconcile template deployment ${deploymentId}: ${errorMessage(error)}`
			);
		}
	}

	private async reconcile(deploymentId: string): Promise<void> {
		const deployment = await this.entityManager.findOne(TemplateDeployment, {
			id: deploymentId,
		});
		if (!deployment) return;
		const sandbox = await this.sandboxes.findOne(deployment.sandboxId, true);
		const operation = deployment.operation;
		if (operation?.kind === TEMPLATE_OPERATION_KIND.DELETE) {
			await this.deletions.runDelete(deployment, operation, sandbox);
			return;
		}
		if (operation?.kind === TEMPLATE_OPERATION_KIND.RESPEC) {
			await this.operations.runRespec(deployment, operation, sandbox);
			return;
		}
		const probe = needsExternalProbe(sandbox)
			? await this.externalProbe(deployment)
			: {};
		const derived = deriveTemplateDeploymentPhase({
			phase: deployment.phase,
			phaseChangedAt: deployment.phaseChangedAt,
			sandbox,
			externalProbeOk:
				probe.externalProbeOk === undefined
					? deployment.externalProbeOk
					: probe.externalProbeOk,
			now: new Date(),
		});
		const update: TemplateDeploymentUpdate = {
			...probe,
			...(derived.phase !== deployment.phase && { phase: derived.phase }),
			...(derived.failure
				? {
						errorCode: derived.failure.code,
						errorReason: derived.failure.reason.slice(
							0,
							TEMPLATE_COLUMN_LENGTHS.errorReason
						),
					}
				: !FAILED_PHASES.has(derived.phase) && {
						errorCode: null,
						errorReason: null,
					}),
		};
		if (this.changes(deployment, update)) {
			await updateTemplateDeployment(this.entityManager, deployment, update);
		}
	}

	private async externalProbe(
		deployment: TemplateDeployment
	): Promise<
		Pick<TemplateDeploymentUpdate, 'externalProbeAt' | 'externalProbeOk'>
	> {
		const due =
			!PROBED_PHASES.has(deployment.phase) ||
			deployment.externalProbeAt === null ||
			Date.now() - deployment.externalProbeAt.getTime() >=
				TEMPLATE_DEPLOYMENT_RECONCILE.probeIntervalMilliseconds;
		if (!due) return {};
		const manifest = await this.views.manifestOf(deployment);
		const state = await this.context.load(deployment, manifest);
		return {
			externalProbeAt: new Date(),
			externalProbeOk: await this.probes.probe(state),
		};
	}

	private changes(
		deployment: TemplateDeployment,
		update: TemplateDeploymentUpdate
	): boolean {
		return Object.entries(update).some(
			([key, value]) =>
				key === 'externalProbeAt' ||
				deployment[key as keyof TemplateDeploymentUpdate] !== value
		);
	}
}
