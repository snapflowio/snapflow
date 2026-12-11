/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateEnvVariableRequest,
	TemplateInputValues,
	TemplateLicenceAcceptanceRequest,
	TemplatePublicPorts,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import {
	isTemplateConfidentialInput,
	isTemplateInputRequired,
} from '@snapflow/schemas/template/utils/template-input.util';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { VolumeBackupScheduleManager } from '../../sandbox/managers/backup/volume-backup-schedule.manager';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import { VolumeService } from '../../volume/services/volume.service';
import { TemplateDeployment } from '../entities/template-deployment.entity';
import { TemplateDeploymentSecret } from '../entities/template-deployment-secret.entity';
import { TemplateDeploymentVolume } from '../entities/template-deployment-volume.entity';
import { TemplateVersion } from '../entities/template-version.entity';
import {
	TEMPLATE_OPERATION_KIND,
	type TemplateRespecReason,
} from '../enums/template-deployment-operation.enum';
import {
	TEMPLATE_DEPLOYMENT_PHASE,
	type TemplateDeploymentPhase,
} from '../enums/template-deployment-phase.enum';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateConflictException } from '../exceptions/template-conflict.exception';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';
import { publishedTemplateExposures } from '../utils/template-exposure.util';
import { applicableTemplatePublicPorts } from '../utils/template-public-port.util';
import { respecifiedTemplateResources } from '../utils/template-resources.util';
import { TemplateDeploymentProvisioningService } from './template-deployment-provisioning.service';
import { TemplateEnvVariableService } from './template-env-variable.service';
import { TemplateExposureProvisioningService } from './template-exposure-provisioning.service';
import { TemplateLicenceService } from './template-licence.service';
import { TemplatePublicPortService } from './template-public-port.service';

export const CHANGEABLE_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TEMPLATE_DEPLOYMENT_PHASE.READY,
	TEMPLATE_DEPLOYMENT_PHASE.UNREACHABLE,
	TEMPLATE_DEPLOYMENT_PHASE.STOPPED,
	TEMPLATE_DEPLOYMENT_PHASE.FAILED,
	TEMPLATE_DEPLOYMENT_PHASE.RESPEC_FAILED,
]);

export interface TemplateRespecRequest {
	readonly deployment: TemplateDeployment;
	readonly target: TemplateVersion;
	readonly previousVersionKey: string | null;
	readonly inputs: TemplateInputValues;
	readonly secretValues: TemplateInputValues;
	readonly env?: readonly TemplateEnvVariableRequest[];
	readonly publicPorts?: TemplatePublicPorts;
	readonly acceptLicences?: readonly TemplateLicenceAcceptanceRequest[];
	readonly reason: TemplateRespecReason;
	readonly takeBackup: boolean;
	readonly authContext: OrganizationAuthContext;
	readonly requestIp: string | undefined;
}

export function assertTemplateDeploymentChangeable(
	deployment: Pick<TemplateDeployment, 'phase'>,
	phases: ReadonlySet<TemplateDeploymentPhase> = CHANGEABLE_PHASES
): void {
	if (!phases.has(deployment.phase)) {
		throw new TemplateConflictException(
			TemplateErrorCode.DEPLOYMENT_STATE_INVALID,
			`The deployment is ${deployment.phase}. Wait until it is ready, stopped or failed, then try again.`
		);
	}
}

function assertRequiredInputs(
	manifest: Pick<TemplateManifest, 'inputs'>,
	inputs: TemplateInputValues,
	secretValues: TemplateInputValues,
	secrets: ReadonlySet<string>
): void {
	const missing = manifest.inputs.filter((input) => {
		if (!isTemplateInputRequired(input)) return false;
		if (isTemplateConfidentialInput(input)) {
			return !secrets.has(input.name) && secretValues[input.name] === undefined;
		}
		return inputs[input.name] === undefined;
	});
	if (missing.length > 0) {
		throw new TemplateUnprocessableException(
			TemplateErrorCode.INPUTS_INVALID,
			`Set the inputs ${missing.map(({ name }) => name).join(', ')}.`
		);
	}
}

@Injectable()
export class TemplateRespecRequestService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: SandboxService,
		private readonly volumes: VolumeService,
		private readonly volumeBackups: VolumeBackupScheduleManager,
		private readonly licences: TemplateLicenceService,
		private readonly provisioning: TemplateDeploymentProvisioningService,
		private readonly exposures: TemplateExposureProvisioningService,
		private readonly envVariables: TemplateEnvVariableService,
		private readonly publicPorts: TemplatePublicPortService
	) {}

	async request(request: TemplateRespecRequest): Promise<void> {
		const { deployment, target, authContext } = request;
		const { manifest } = target;
		const sandbox = await this.sandboxes.findOne(deployment.sandboxId);
		const secretRows = await this.entityManager.find(TemplateDeploymentSecret, {
			deploymentId: deployment.id,
		});
		const existingSecrets = new Map(
			secretRows.map(({ inputName, secretId }) => [inputName, secretId])
		);
		assertRequiredInputs(
			manifest,
			request.inputs,
			request.secretValues,
			new Set(existingSecrets.keys())
		);
		const resources = respecifiedTemplateResources(manifest, request.inputs, {
			cpu: sandbox.cpu,
			memoryGiB: sandbox.mem,
			diskGiB: sandbox.disk,
		});
		if (resources.gpu !== sandbox.gpu) {
			throw new TemplateUnprocessableException(
				TemplateErrorCode.RESOURCES_INVALID,
				'These inputs need a different GPU setup than the deployment has. Deploy the template again to change the GPU.'
			);
		}
		await this.exposures.assertPublicIngress(
			publishedTemplateExposures(manifest, request.inputs)
		);
		const envRows = await this.envVariables.find(deployment.id);
		this.envVariables.assertAllowed(
			manifest,
			(request.env ?? envRows).map(({ name }) => name)
		);
		const publicPorts =
			request.publicPorts ??
			applicableTemplatePublicPorts(
				manifest,
				request.inputs,
				deployment.publicPorts
			);
		await this.publicPorts.assertChoosable(
			manifest,
			request.inputs,
			publicPorts,
			{
				organizationId: deployment.organizationId,
				sandboxId: deployment.sandboxId,
			}
		);
		const licences = this.licences.decide(
			manifest,
			request.acceptLicences,
			await this.licences.acceptedRevisions(deployment.id)
		);
		const backupRequested =
			request.takeBackup && (await this.backUp(deployment, sandbox));

		await this.entityManager.transactional(async (manager) => {
			const locked = await manager.findOneOrFail(
				TemplateDeployment,
				{ id: deployment.id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			assertTemplateDeploymentChangeable(locked);
			const owner = {
				organizationId: deployment.organizationId,
				deploymentId: deployment.id,
				slug: deployment.slug,
				principal: authContext.principal,
			};
			const created = await this.provisioning.provisionSecrets(
				manager,
				owner,
				manifest,
				request.secretValues,
				existingSecrets
			);
			this.provisioning.persistSecretRows(manager, deployment.id, created);
			if (request.env !== undefined) {
				await this.envVariables.replaceRows(
					manager,
					deployment.id,
					await this.envVariables.provision(
						manager,
						owner,
						request.env,
						envRows
					)
				);
			}
			this.licences.record(manager, {
				organizationId: deployment.organizationId,
				deploymentId: deployment.id,
				templateId: deployment.templateId,
				versionKey: target.versionKey,
				licences: licences.newlyAccepted,
				authContext,
				requestIp: request.requestIp,
			});
			locked.version = manager.getReference(TemplateVersion, [
				target.templateId,
				target.versionKey,
			]);
			locked.previousVersion =
				request.previousVersionKey === null
					? locked.previousVersion
					: manager.getReference(TemplateVersion, [
							target.templateId,
							request.previousVersionKey,
						]);
			locked.inputs = request.inputs;
			locked.publicPorts = publicPorts;
			locked.phase = TEMPLATE_DEPLOYMENT_PHASE.RESPECIFYING;
			locked.phaseChangedAt = new Date();
			locked.errorCode = null;
			locked.errorReason = null;
			locked.operation = {
				kind: TEMPLATE_OPERATION_KIND.RESPEC,
				reason: request.reason,
				requestedBy: authContext.principal,
				resources,
				backupRequested,
				startAfter: sandbox.state !== SandboxState.STOPPED,
			};
		});
	}

	private async backUp(
		deployment: TemplateDeployment,
		sandbox: Sandbox
	): Promise<boolean> {
		if (sandbox.state !== SandboxState.STARTED || !sandbox.machineId) {
			return false;
		}
		const rows = await this.entityManager.find(TemplateDeploymentVolume, {
			deploymentId: deployment.id,
		});
		const volumeIds: string[] = [];
		for (const { volumeId } of rows) {
			const volume = await this.volumes.findOne(
				deployment.organizationId,
				volumeId
			);
			if (volume.backupEnabled) volumeIds.push(volume.id);
		}
		if (volumeIds.length === 0) return false;
		await this.volumeBackups.backUpNow({
			sandboxId: sandbox.id,
			machineId: sandbox.machineId,
			organizationId: deployment.organizationId,
			volumeIds,
		});
		return true;
	}
}
