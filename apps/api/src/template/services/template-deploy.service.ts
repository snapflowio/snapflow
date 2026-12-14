/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable } from '@nestjs/common';
import { buildInputValuesSchema } from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import type { Request } from 'express';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { errorConstraint } from '../../common/utils/error/error.util';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import type { IdempotentExecutionResult } from '../../idempotency/types/idempotent-request.types';
import { OrganizationService } from '../../organization/services/organization.service';
import { lockOrganizationAdmission } from '../../placement/utils/organization-admission.util';
import { SandboxApiKeyBudgetService } from '../../sandbox/services/admission/sandbox-api-key-budget.service';
import { SandboxSnapshotCreateService } from '../../sandbox/services/lifecycle/sandbox-snapshot-create.service';
import type { SandboxRuntimePreparation } from '../../sandbox/types/sandbox-platform-fields.types';
import { attributeToApiKey } from '../../sandbox/utils/sandbox-api-key.util';
import {
	TEMPLATE_DEPLOYMENT_ROUTE,
	TEMPLATE_SANDBOX_LABEL,
	TEMPLATE_SLUG,
} from '../constants/template-deployment.constants';
import type {
	DeployTemplateRequestDto,
	TemplateDeploymentDto,
} from '../dto/template-deployment.dto';
import { TemplateDeployment } from '../entities/template-deployment.entity';
import { TemplateDeploymentVolume } from '../entities/template-deployment-volume.entity';
import { TemplateVersion } from '../entities/template-version.entity';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateConflictException } from '../exceptions/template-conflict.exception';
import { resolvedTemplateOutputs } from '../utils/template-deployment-values.util';
import { withTemplateEnvVariables } from '../utils/template-env-variable.util';
import { publishedTemplateExposures } from '../utils/template-exposure.util';
import {
	parseTemplateInputValues,
	publicTemplateInputValues,
} from '../utils/template-inputs.util';
import {
	effectiveTemplateResources,
	templateInputValuesWithDefaults,
} from '../utils/template-resources.util';
import {
	templateCreateSandbox,
	templatePlacement,
} from '../utils/template-sandbox.util';
import {
	templateSandboxName,
	templateSlugBase,
	templateSlugCandidate,
} from '../utils/template-slug.util';
import {
	resolveTemplateRuntime,
	resolveTemplateSecretEnv,
} from '../utils/template-value-source.util';
import { templateVolumeSizes } from '../utils/template-volume.util';
import { TemplateDeployVersionService } from './template-deploy-version.service';
import { TemplateDeploymentContextService } from './template-deployment-context.service';
import { TemplateDeploymentProvisioningService } from './template-deployment-provisioning.service';
import { TemplateDeploymentViewService } from './template-deployment-view.service';
import { TemplateEnvVariableService } from './template-env-variable.service';
import { TemplateExposureProvisioningService } from './template-exposure-provisioning.service';
import { TemplateLicenceService } from './template-licence.service';
import { TemplatePublicPortService } from './template-public-port.service';

const SLUG_UNIQUE_CONSTRAINT = 'UQ_template_deployment_slug';

export interface TemplateDeployCommand {
	readonly templateId: string;
	readonly request: DeployTemplateRequestDto;
	readonly authContext: OrganizationAuthContext;
	readonly idempotencyKey: string;
	readonly httpRequest: Request;
}

function slugConflict(error: unknown): unknown {
	if (
		isUniqueViolation(error) &&
		errorConstraint(error) === SLUG_UNIQUE_CONSTRAINT
	) {
		return new TemplateConflictException(
			TemplateErrorCode.DEPLOYMENT_SLUG_UNAVAILABLE,
			'Another deployment took the same address at the same time. Try again.'
		);
	}
	return error;
}

@Injectable()
export class TemplateDeployService {
	constructor(
		private readonly versionSelection: TemplateDeployVersionService,
		private readonly licences: TemplateLicenceService,
		private readonly provisioning: TemplateDeploymentProvisioningService,
		private readonly exposures: TemplateExposureProvisioningService,
		private readonly envVariables: TemplateEnvVariableService,
		private readonly publicPorts: TemplatePublicPortService,
		private readonly context: TemplateDeploymentContextService,
		private readonly views: TemplateDeploymentViewService,
		private readonly snapshotCreates: SandboxSnapshotCreateService,
		private readonly apiKeyBudgets: SandboxApiKeyBudgetService,
		private readonly idempotency: ApiIdempotentRequestService,
		private readonly organizations: OrganizationService
	) {}

	deploy(
		command: TemplateDeployCommand
	): Promise<IdempotentExecutionResult<TemplateDeploymentDto>> {
		const { authContext } = command;
		return this.idempotency.execute(
			{
				key: command.idempotencyKey,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: TEMPLATE_DEPLOYMENT_ROUTE.deploy,
				fingerprintInput: {
					templateId: command.templateId,
					request: command.request,
				},
			},
			async (manager) => {
				try {
					const body = await this.create(manager, command);
					return {
						body,
						status: HttpStatus.ACCEPTED,
						resource: {
							type: AuditTarget.TEMPLATE_DEPLOYMENT,
							id: body.id,
						},
					};
				} catch (error) {
					throw slugConflict(error);
				}
			}
		);
	}

	private async uniqueSlug(
		manager: EntityManager,
		name: string,
		templateId: string
	): Promise<string> {
		const base = templateSlugBase(name, templateId);
		for (let attempt = 0; attempt < TEMPLATE_SLUG.attempts; attempt += 1) {
			const slug = templateSlugCandidate(base);
			if ((await manager.count(TemplateDeployment, { slug })) === 0) {
				return slug;
			}
		}
		throw new TemplateConflictException(
			TemplateErrorCode.DEPLOYMENT_SLUG_UNAVAILABLE,
			'No free address was found for this deployment name. Choose another name.'
		);
	}

	private async create(
		manager: EntityManager,
		command: TemplateDeployCommand
	): Promise<TemplateDeploymentDto> {
		const { request, authContext, templateId } = command;
		const { organizationId } = authContext;
		const version = await this.versionSelection.select(
			templateId,
			request.versionKey
		);
		const { manifest } = version;
		const values = parseTemplateInputValues(
			buildInputValuesSchema(manifest),
			request.inputs
		);
		const allValues = templateInputValuesWithDefaults(manifest, values);
		const inputs = publicTemplateInputValues(manifest, allValues);
		const resources = effectiveTemplateResources(
			manifest,
			allValues,
			request.resources
		);
		const volumeSizes = templateVolumeSizes(manifest, request.volumes);
		const licences = this.licences.decide(manifest, request.acceptLicences);
		const published = publishedTemplateExposures(manifest, inputs);
		await this.exposures.assertPublicIngress(published);
		const env = request.env ?? [];
		this.envVariables.assertAllowed(
			manifest,
			env.map(({ name }) => name)
		);
		const publicPorts = request.publicPorts ?? {};
		await this.publicPorts.assertChoosable(manifest, inputs, publicPorts);

		await lockOrganizationAdmission(
			manager,
			this.organizations,
			organizationId
		);
		const slug = await this.uniqueSlug(manager, request.name, templateId);
		const target = {
			organizationId,
			deploymentId: randomUUID(),
			slug,
			principal: authContext.principal,
		};
		const sandboxId = randomUUID();
		const secrets = await this.provisioning.provisionSecrets(
			manager,
			target,
			manifest,
			values,
			new Map()
		);
		const envRows = await this.envVariables.provision(manager, target, env, []);
		const volumes = await this.provisioning.provisionVolumes(
			manager,
			target,
			manifest,
			volumeSizes
		);
		const contextInput = {
			deployment: { id: target.deploymentId, name: request.name, slug },
			manifest,
			inputs,
			sandboxId,
			resources,
			acceptedLicences: licences.accepted,
			secretIds: new Map(
				secrets.map(({ inputName, secretId }) => [inputName, secretId])
			),
		};
		const createSandbox = templateCreateSandbox({
			name: templateSandboxName(slug),
			manifest,
			runtime: withTemplateEnvVariables(
				{
					env: {},
					secretEnv: resolveTemplateSecretEnv(
						manifest,
						this.context.valueContext({
							...contextInput,
							reservedPorts: new Map(),
						})
					),
				},
				envRows
			),
			resources,
			volumes,
			placement: templatePlacement(
				request.placement,
				resources.minimumGpuMemoryGiB
			),
		});
		let reservedPorts: ReadonlyMap<string, number> = new Map();
		const prepareRuntime: SandboxRuntimePreparation = async (
			sandboxManager,
			sandbox
		) => {
			const exposures = await this.exposures.provisionExposures(
				sandboxManager,
				target,
				sandbox.id,
				{ manifest, published, publicPorts }
			);
			reservedPorts = await this.context.reservedPorts(
				sandboxManager,
				exposures
			);
			const runtime = withTemplateEnvVariables(
				resolveTemplateRuntime(
					manifest,
					this.context.valueContext({ ...contextInput, reservedPorts })
				),
				envRows
			);
			sandbox.env = runtime.env;
			sandbox.entrypoint = runtime.command ?? null;
		};
		await this.apiKeyBudgets.assertCreate(
			manager,
			authContext,
			createSandbox,
			command.httpRequest.ip
		);
		const sandbox = await this.snapshotCreates.create(
			createSandbox,
			organizationId,
			authContext.principal,
			true,
			command.httpRequest.ip,
			manager,
			{
				id: sandboxId,
				sourceImage: version.imageReference,
				labels: {
					[TEMPLATE_SANDBOX_LABEL.template]: templateId,
					[TEMPLATE_SANDBOX_LABEL.deployment]: target.deploymentId,
				},
				entrypoint: null,
				osUser: null,
				prepareRuntime,
			}
		);
		await attributeToApiKey(manager, sandbox, authContext.credential);

		const deployment = manager.create(TemplateDeployment, {
			id: target.deploymentId,
			organizationId,
			templateId,
			version: manager.getReference(TemplateVersion, [
				templateId,
				version.versionKey,
			]),
			previousVersion: null,
			name: request.name,
			slug,
			sandboxId: sandbox.id,
			inputs,
			publicPorts,
		});
		manager.persist(deployment);
		this.provisioning.persistSecretRows(manager, deployment.id, secrets);
		this.envVariables.persistRows(manager, deployment.id, envRows);
		for (const volume of volumes) {
			manager.persist(
				manager.create(TemplateDeploymentVolume, {
					deploymentId: deployment.id,
					name: volume.name,
					volumeId: volume.volumeId,
				})
			);
		}
		this.licences.record(manager, {
			organizationId,
			deploymentId: deployment.id,
			templateId,
			versionKey: version.versionKey,
			licences: licences.newlyAccepted,
			authContext,
			requestIp: command.httpRequest.ip,
		});
		await manager.flush();

		return this.views.toDto(deployment, {
			deployableVersionKey: version.versionKey,
			address: this.context.addressHostname(slug, published),
			outputs: resolvedTemplateOutputs(
				manifest,
				this.context.valueContext({ ...contextInput, reservedPorts })
			),
			termination: null,
			env: envRows,
		});
	}
}
