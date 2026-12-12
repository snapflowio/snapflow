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
import type {
	DeleteTemplateDeploymentQuery,
	TemplateInputValues,
	UpdateTemplateDeploymentRequest,
	UpgradeTemplateDeploymentRequest,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import {
	buildInputValuesSchema,
	TEMPLATE_INPUT_VALUES_MODE,
} from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { permissionPairs } from '../../organization/utils/organization-permissions.util';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import type { TemplateDeploymentDto } from '../dto/template-deployment.dto';
import { TemplateDeployment } from '../entities/template-deployment.entity';
import type { TemplateVersion } from '../entities/template-version.entity';
import {
	TEMPLATE_OPERATION_KIND,
	TEMPLATE_RESPEC_REASON,
	type TemplateRespecReason,
} from '../enums/template-deployment-operation.enum';
import { TEMPLATE_DEPLOYMENT_PHASE } from '../enums/template-deployment-phase.enum';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateConflictException } from '../exceptions/template-conflict.exception';
import { updateTemplateDeployment } from '../queries/template-deployment.query';
import {
	parseTemplateInputValues,
	publicTemplateInputValues,
} from '../utils/template-inputs.util';
import { templateInputValuesWithDefaults } from '../utils/template-resources.util';
import {
	assertTemplateUpgradeCompatible,
	carriedTemplateInputs,
} from '../utils/template-upgrade.util';
import { TemplateCatalogService } from './template-catalog.service';
import { TemplateDeploymentReconcilerService } from './template-deployment-reconciler.service';
import { TemplateDeploymentViewService } from './template-deployment-view.service';
import {
	assertTemplateDeploymentChangeable,
	TemplateRespecRequestService,
} from './template-respec-request.service';
import { TemplateSandboxControlService } from './template-sandbox-control.service';
import { TemplateVersionService } from './template-version.service';

const DELETE_DATA_PERMISSIONS = permissionPairs({
	volumes: ['delete'],
	secrets: ['delete'],
});

const RETRYABLE_PHASES = new Set([
	TEMPLATE_DEPLOYMENT_PHASE.FAILED,
	TEMPLATE_DEPLOYMENT_PHASE.RESPEC_FAILED,
]);

export interface TemplateDeploymentCaller {
	readonly authContext: OrganizationAuthContext;
	readonly requestIp: string | undefined;
}

@Injectable()
export class TemplateDeploymentOperationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly catalog: TemplateCatalogService,
		private readonly versions: TemplateVersionService,
		private readonly views: TemplateDeploymentViewService,
		private readonly respecs: TemplateRespecRequestService,
		private readonly sandboxControl: TemplateSandboxControlService,
		private readonly sandboxes: SandboxService,
		private readonly reconciler: TemplateDeploymentReconcilerService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async update(
		caller: TemplateDeploymentCaller,
		deploymentId: string,
		request: UpdateTemplateDeploymentRequest
	): Promise<TemplateDeploymentDto> {
		const { organizationId } = caller.authContext;
		const deployment = await this.views.find(organizationId, deploymentId);
		if (
			request.inputs !== undefined ||
			request.env !== undefined ||
			request.publicPorts !== undefined
		) {
			assertTemplateDeploymentChangeable(deployment);
			const version = await this.currentVersion(deployment);
			const updates =
				request.inputs === undefined
					? {}
					: parseTemplateInputValues(
							buildInputValuesSchema(version.manifest, {
								mode: TEMPLATE_INPUT_VALUES_MODE.UPDATE,
								current: deployment.inputs,
							}),
							request.inputs
						);
			await this.respec(caller, deployment, {
				target: version,
				previousVersionKey: null,
				updates,
				carried: deployment.inputs,
				env: request.env,
				publicPorts: request.publicPorts,
				reason: TEMPLATE_RESPEC_REASON.RECONFIGURE,
				takeBackup: false,
			});
		}
		if (request.name !== undefined) {
			await this.entityManager.nativeUpdate(
				TemplateDeployment,
				{ id: deployment.id },
				{ name: request.name, updatedAt: new Date() }
			);
		}
		return this.describe(organizationId, deploymentId);
	}

	async upgrade(
		caller: TemplateDeploymentCaller,
		deploymentId: string,
		request: UpgradeTemplateDeploymentRequest
	): Promise<TemplateDeploymentDto> {
		const { organizationId } = caller.authContext;
		const deployment = await this.views.find(organizationId, deploymentId);
		assertTemplateDeploymentChangeable(deployment);
		const { deployable } = await this.catalog.resolve(deployment.templateId);
		if (
			!deployable ||
			deployable.versionKey === deployment.version.versionKey
		) {
			throw new TemplateConflictException(
				TemplateErrorCode.DEPLOYMENT_UP_TO_DATE,
				'The deployment already runs the newest version of the template.'
			);
		}
		if (
			request.versionKey !== undefined &&
			request.versionKey !== deployable.versionKey
		) {
			throw new TemplateConflictException(
				TemplateErrorCode.DEPLOYMENT_VERSION_CHANGED,
				`The newest version is now ${deployable.versionKey}. Review it, then upgrade again.`
			);
		}
		const current = await this.currentVersion(deployment);
		assertTemplateUpgradeCompatible(current.manifest, deployable.manifest);
		const carried = carriedTemplateInputs(
			deployable.manifest,
			deployment.inputs
		);
		const updates = parseTemplateInputValues(
			buildInputValuesSchema(deployable.manifest, {
				mode: TEMPLATE_INPUT_VALUES_MODE.UPDATE,
				current: carried,
			}),
			request.inputs
		);
		await this.respec(caller, deployment, {
			target: deployable,
			previousVersionKey: current.versionKey,
			updates,
			carried,
			acceptLicences: request.acceptLicences,
			reason: TEMPLATE_RESPEC_REASON.UPGRADE,
			takeBackup: true,
		});
		return this.describe(organizationId, deploymentId);
	}

	async rollback(
		caller: TemplateDeploymentCaller,
		deploymentId: string
	): Promise<TemplateDeploymentDto> {
		const { organizationId } = caller.authContext;
		const deployment = await this.views.find(organizationId, deploymentId);
		assertTemplateDeploymentChangeable(deployment);
		if (!deployment.previousVersion) {
			throw new TemplateConflictException(
				TemplateErrorCode.DEPLOYMENT_NO_PREVIOUS_VERSION,
				'The deployment has no earlier version to roll back to.'
			);
		}
		const target = await this.versions.getVersion({
			templateId: deployment.templateId,
			versionKey: deployment.previousVersion.versionKey,
		});
		const carried = carriedTemplateInputs(target.manifest, deployment.inputs);
		parseTemplateInputValues(
			buildInputValuesSchema(target.manifest).partial(),
			carried
		);
		await this.respec(caller, deployment, {
			target,
			previousVersionKey: deployment.version.versionKey,
			updates: {},
			carried,
			reason: TEMPLATE_RESPEC_REASON.ROLLBACK,
			takeBackup: false,
		});
		return this.describe(organizationId, deploymentId);
	}

	async retry(
		caller: TemplateDeploymentCaller,
		deploymentId: string
	): Promise<TemplateDeploymentDto> {
		const { organizationId } = caller.authContext;
		const deployment = await this.views.find(organizationId, deploymentId);
		assertTemplateDeploymentChangeable(deployment, RETRYABLE_PHASES);
		if (deployment.phase === TEMPLATE_DEPLOYMENT_PHASE.RESPEC_FAILED) {
			await this.respec(caller, deployment, {
				target: await this.currentVersion(deployment),
				previousVersionKey: null,
				updates: {},
				carried: deployment.inputs,
				reason: TEMPLATE_RESPEC_REASON.RETRY,
				takeBackup: false,
			});
		} else {
			await this.sandboxControl.start(
				await this.sandboxes.findOne(deployment.sandboxId)
			);
			await updateTemplateDeployment(this.entityManager, deployment, {
				phase: TEMPLATE_DEPLOYMENT_PHASE.STARTING,
				errorCode: null,
				errorReason: null,
			});
		}
		return this.describe(organizationId, deploymentId);
	}

	async delete(
		caller: TemplateDeploymentCaller,
		deploymentId: string,
		query: DeleteTemplateDeploymentQuery
	): Promise<TemplateDeploymentDto> {
		const { organizationId } = caller.authContext;
		await this.views.find(organizationId, deploymentId);
		if (query.deleteData) await this.assertMayDeleteData(caller.authContext);
		await this.entityManager.transactional(async (manager) => {
			const deployment = await manager.findOneOrFail(
				TemplateDeployment,
				{ id: deploymentId, organizationId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (deployment.phase === TEMPLATE_DEPLOYMENT_PHASE.DELETING) return;
			deployment.phase = TEMPLATE_DEPLOYMENT_PHASE.DELETING;
			deployment.phaseChangedAt = new Date();
			deployment.operation = {
				kind: TEMPLATE_OPERATION_KIND.DELETE,
				deleteData: query.deleteData,
			};
		});
		return this.describe(organizationId, deploymentId);
	}

	private async respec(
		caller: TemplateDeploymentCaller,
		deployment: TemplateDeployment,
		change: {
			readonly target: TemplateVersion;
			readonly previousVersionKey: string | null;
			readonly updates: TemplateInputValues;
			readonly carried: TemplateInputValues;
			readonly acceptLicences?: UpgradeTemplateDeploymentRequest['acceptLicences'];
			readonly env?: UpdateTemplateDeploymentRequest['env'];
			readonly publicPorts?: UpdateTemplateDeploymentRequest['publicPorts'];
			readonly reason: TemplateRespecReason;
			readonly takeBackup: boolean;
		}
	): Promise<void> {
		const { manifest } = change.target;
		await this.respecs.request({
			deployment,
			target: change.target,
			previousVersionKey: change.previousVersionKey,
			inputs: publicTemplateInputValues(
				manifest,
				templateInputValuesWithDefaults(manifest, {
					...change.carried,
					...change.updates,
				})
			),
			secretValues: change.updates,
			env: change.env,
			publicPorts: change.publicPorts,
			acceptLicences: change.acceptLicences,
			reason: change.reason,
			takeBackup: change.takeBackup,
			authContext: caller.authContext,
			requestIp: caller.requestIp,
		});
	}

	private async assertMayDeleteData(
		authContext: OrganizationAuthContext
	): Promise<void> {
		const granted = await this.organizationAccess.grantedToContext(
			authContext,
			DELETE_DATA_PERMISSIONS
		);
		if (granted.length !== DELETE_DATA_PERMISSIONS.length) {
			throw new AccessDeniedException();
		}
	}

	private currentVersion(
		deployment: TemplateDeployment
	): Promise<TemplateVersion> {
		return this.versions.getVersion({
			templateId: deployment.templateId,
			versionKey: deployment.version.versionKey,
		});
	}

	private async describe(
		organizationId: string,
		deploymentId: string
	): Promise<TemplateDeploymentDto> {
		const described = await this.views.get(organizationId, deploymentId);
		void this.reconciler.reconcileDeployment(deploymentId);
		return described;
	}
}
