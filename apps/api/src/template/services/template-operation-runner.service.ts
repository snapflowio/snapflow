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
import { errorMessage } from '../../common/utils/error/error.util';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { StateChangeInProgressException } from '../../sandbox/exceptions/state-change-in-progress.exception';
import { SandboxRespecService } from '../../sandbox/services/lifecycle/sandbox-respec.service';
import { VolumeBackupState } from '../../volume/enums/volume-backup-state.enum';
import { VolumeService } from '../../volume/services/volume.service';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import type { TemplateDeployment } from '../entities/template-deployment.entity';
import { TemplateDeploymentSecret } from '../entities/template-deployment-secret.entity';
import { TemplateDeploymentVolume } from '../entities/template-deployment-volume.entity';
import {
	TEMPLATE_DEPLOYMENT_FAILURE,
	type TemplateDeploymentFailure,
} from '../enums/template-deployment-failure.enum';
import { TEMPLATE_DEPLOYMENT_PHASE } from '../enums/template-deployment-phase.enum';
import { updateTemplateDeployment } from '../queries/template-deployment.query';
import type { TemplateRespecOperation } from '../types/template-deployment-operation.types';
import { withTemplateEnvVariables } from '../utils/template-env-variable.util';
import { publishedTemplateExposures } from '../utils/template-exposure.util';
import { templateSandboxWorkload } from '../utils/template-sandbox.util';
import { resolveTemplateRuntime } from '../utils/template-value-source.util';
import { TemplateDeploymentContextService } from './template-deployment-context.service';
import { TemplateEnvVariableService } from './template-env-variable.service';
import { TemplateExposureProvisioningService } from './template-exposure-provisioning.service';
import {
	isStoppedAtRest,
	TemplateSandboxControlService,
} from './template-sandbox-control.service';
import { TemplateVersionService } from './template-version.service';

@Injectable()
export class TemplateOperationRunnerService {
	private readonly logger = new Logger(TemplateOperationRunnerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly versions: TemplateVersionService,
		private readonly context: TemplateDeploymentContextService,
		private readonly exposures: TemplateExposureProvisioningService,
		private readonly envVariables: TemplateEnvVariableService,
		private readonly sandboxes: TemplateSandboxControlService,
		private readonly respecs: SandboxRespecService,
		private readonly volumes: VolumeService
	) {}

	async runRespec(
		deployment: TemplateDeployment,
		operation: TemplateRespecOperation,
		sandbox: Sandbox
	): Promise<void> {
		if (operation.backupRequested && !(await this.backupSettled(deployment))) {
			return;
		}
		if (sandbox.isErrored()) {
			await this.fail(
				deployment,
				TEMPLATE_DEPLOYMENT_FAILURE.RESPEC_FAILED,
				'The sandbox failed before the deployment could be re-specified.'
			);
			return;
		}
		if (!isStoppedAtRest(sandbox)) {
			await this.sandboxes.stopGracefully(sandbox);
			return;
		}
		try {
			await this.respec(deployment, operation, sandbox);
			if (operation.startAfter) await this.sandboxes.start(sandbox);
			await updateTemplateDeployment(this.entityManager, deployment, {
				phase: operation.startAfter
					? TEMPLATE_DEPLOYMENT_PHASE.STARTING
					: TEMPLATE_DEPLOYMENT_PHASE.STOPPED,
				operation: null,
				errorCode: null,
				errorReason: null,
			});
		} catch (error) {
			if (error instanceof StateChangeInProgressException) return;
			this.logger.warn(
				`Re-specifying template deployment ${deployment.id} failed: ${errorMessage(error)}`
			);
			await this.fail(
				deployment,
				TEMPLATE_DEPLOYMENT_FAILURE.RESPEC_FAILED,
				errorMessage(error)
			);
		}
	}

	private async respec(
		deployment: TemplateDeployment,
		operation: TemplateRespecOperation,
		sandbox: Sandbox
	): Promise<void> {
		const version = await this.versions.getVersion({
			templateId: deployment.templateId,
			versionKey: deployment.version.versionKey,
		});
		const { manifest } = version;
		await this.entityManager.transactional((manager) =>
			this.exposures.reconcileExposures(manager, deployment, sandbox.id, {
				manifest,
				published: publishedTemplateExposures(manifest, deployment.inputs),
				publicPorts: deployment.publicPorts,
			})
		);
		const [state, secretRows, envRows, acceptedLicences] = await Promise.all([
			this.context.load(deployment, manifest),
			this.entityManager.find(TemplateDeploymentSecret, {
				deploymentId: deployment.id,
			}),
			this.envVariables.find(deployment.id),
			this.context.acceptedLicences(deployment.id),
		]);
		const runtime = withTemplateEnvVariables(
			resolveTemplateRuntime(
				manifest,
				this.context.valueContext({
					deployment,
					manifest,
					inputs: deployment.inputs,
					sandboxId: sandbox.id,
					resources: operation.resources,
					reservedPorts: state.reservedPorts,
					secretIds: new Map(
						secretRows.map(({ inputName, secretId }) => [inputName, secretId])
					),
					acceptedLicences,
				})
			),
			envRows
		);
		await this.respecs.respec(sandbox.id, deployment.organizationId, {
			sourceImage: version.imageReference,
			env: runtime.env,
			entrypoint: runtime.command ?? null,
			workload: templateSandboxWorkload(manifest.workload),
			resources: {
				cpu: operation.resources.cpu,
				memory: operation.resources.memoryGiB,
				disk: operation.resources.diskGiB,
			},
			secretBindings: {
				bindings: runtime.secretEnv,
				principal: operation.requestedBy,
			},
		});
	}

	private async backupSettled(
		deployment: TemplateDeployment
	): Promise<boolean> {
		const rows = await this.entityManager.find(TemplateDeploymentVolume, {
			deploymentId: deployment.id,
		});
		const states: VolumeBackupState[] = [];
		for (const { volumeId } of rows) {
			const volume = await this.volumes.findOne(
				deployment.organizationId,
				volumeId
			);
			if (volume.backupEnabled) states.push(volume.backupState);
		}
		if (states.includes(VolumeBackupState.PENDING)) return false;
		if (states.includes(VolumeBackupState.ERROR)) {
			await this.fail(
				deployment,
				TEMPLATE_DEPLOYMENT_FAILURE.BACKUP_FAILED,
				'The backup before the upgrade failed, so the deployment was not changed. Retry the upgrade or roll back.'
			);
			return false;
		}
		return true;
	}

	private async fail(
		deployment: TemplateDeployment,
		code: TemplateDeploymentFailure,
		reason: string
	): Promise<void> {
		await updateTemplateDeployment(this.entityManager, deployment, {
			phase: TEMPLATE_DEPLOYMENT_PHASE.RESPEC_FAILED,
			operation: null,
			errorCode: code,
			errorReason: reason.slice(0, TEMPLATE_COLUMN_LENGTHS.errorReason),
		});
	}
}
