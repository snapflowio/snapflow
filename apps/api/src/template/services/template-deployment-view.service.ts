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
import type { SandboxTermination } from '@snapflow/schemas/sandbox/schemas/sandbox-termination.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { sandboxTermination } from '../../sandbox/utils/state/sandbox-termination.util';
import { SecretResourceService } from '../../secrets/services/secret-resource.service';
import type {
	TemplateDeploymentCredentialsDto,
	TemplateDeploymentDto,
	TemplateDeploymentPageDto,
} from '../dto/template-deployment.dto';
import { TemplateDeployment } from '../entities/template-deployment.entity';
import { TemplateDeploymentSecret } from '../entities/template-deployment-secret.entity';
import { TEMPLATE_DEPLOYMENT_PHASE } from '../enums/template-deployment-phase.enum';
import { TemplateDeploymentNotFoundException } from '../exceptions/template-deployment-not-found.exception';
import {
	resolvedTemplateOutputs,
	type TemplateResolvedOutput,
	templateCredentialOutputs,
} from '../utils/template-deployment-values.util';
import {
	type TemplateEnvVariableRow,
	templateEnvVariableDtos,
} from '../utils/template-env-variable.util';
import { TemplateDeploymentContextService } from './template-deployment-context.service';
import { TemplateEnvVariableService } from './template-env-variable.service';
import { TemplateVersionService } from './template-version.service';

export interface TemplateDeploymentDetails {
	readonly deployableVersionKey: string | null;
	readonly address: string | null;
	readonly outputs: readonly TemplateResolvedOutput[];
	readonly termination: SandboxTermination | null;
	readonly env: readonly TemplateEnvVariableRow[];
}

const NO_DETAILS = {
	address: null,
	outputs: [],
	termination: null,
	env: [],
} as const;

@Injectable()
export class TemplateDeploymentViewService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly versions: TemplateVersionService,
		private readonly context: TemplateDeploymentContextService,
		private readonly secrets: SecretResourceService,
		private readonly envVariables: TemplateEnvVariableService
	) {}

	async find(
		organizationId: string,
		deploymentId: string
	): Promise<TemplateDeployment> {
		const deployment = await this.entityManager.findOne(
			TemplateDeployment,
			{ id: deploymentId, organizationId },
			{ refresh: true }
		);
		if (!deployment) {
			throw new TemplateDeploymentNotFoundException(deploymentId);
		}
		return deployment;
	}

	async manifestOf(
		deployment: Pick<TemplateDeployment, 'templateId' | 'version'>
	): Promise<TemplateManifest> {
		const version = await this.versions.getVersion({
			templateId: deployment.templateId,
			versionKey: deployment.version.versionKey,
		});
		return version.manifest;
	}

	async list(
		organizationId: string,
		limit: number,
		cursor?: string
	): Promise<TemplateDeploymentPageDto> {
		const page = await findCursorPage(this.entityManager, TemplateDeployment, {
			where: { organizationId },
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
		const deployableKeys = await this.versions.deployableVersionKeys();
		const items: TemplateDeploymentDto[] = [];
		for (const deployment of page.items) {
			items.push(await this.describe(deployment, deployableKeys));
		}
		return { ...page, items };
	}

	async get(
		organizationId: string,
		deploymentId: string
	): Promise<TemplateDeploymentDto> {
		return this.describe(
			await this.find(organizationId, deploymentId),
			await this.versions.deployableVersionKeys()
		);
	}

	async describe(
		deployment: TemplateDeployment,
		deployableKeys?: ReadonlyMap<string, string>
	): Promise<TemplateDeploymentDto> {
		const deployableVersionKey =
			(deployableKeys ?? (await this.versions.deployableVersionKeys())).get(
				deployment.templateId
			) ?? null;
		if (deployment.phase === TEMPLATE_DEPLOYMENT_PHASE.DELETING) {
			return this.toDto(deployment, { deployableVersionKey, ...NO_DETAILS });
		}
		const manifest = await this.manifestOf(deployment);
		const state = await this.context.load(deployment, manifest);
		const valueContext = this.context.stateContext(
			state,
			await this.context.acceptedLicences(deployment.id)
		);
		return this.toDto(deployment, {
			deployableVersionKey,
			address: state.addressHostname,
			outputs: resolvedTemplateOutputs(manifest, valueContext),
			termination: sandboxTermination(state.sandbox) ?? null,
			env: await this.envVariables.find(deployment.id),
		});
	}

	toDto(
		deployment: TemplateDeployment,
		details: TemplateDeploymentDetails
	): TemplateDeploymentDto {
		return {
			id: deployment.id,
			organizationId: deployment.organizationId,
			templateId: deployment.templateId,
			name: deployment.name,
			slug: deployment.slug,
			versionKey: deployment.version.versionKey,
			previousVersionKey: deployment.previousVersion?.versionKey ?? null,
			deployableVersionKey: details.deployableVersionKey,
			sandboxId: deployment.sandboxId,
			phase: deployment.phase,
			phaseChangedAt: deployment.phaseChangedAt.toISOString(),
			address: details.address,
			inputs: deployment.inputs,
			env: templateEnvVariableDtos(details.env),
			publicPorts: deployment.publicPorts,
			outputs: [...details.outputs],
			externalProbeAt: toIsoStringOrNull(deployment.externalProbeAt),
			externalProbeOk: deployment.externalProbeOk,
			errorCode: deployment.errorCode,
			errorReason: deployment.errorReason,
			termination: details.termination,
			createdAt: deployment.createdAt.toISOString(),
			updatedAt: deployment.updatedAt.toISOString(),
		};
	}

	async credentials(
		organizationId: string,
		deploymentId: string
	): Promise<TemplateDeploymentCredentialsDto> {
		const deployment = await this.find(organizationId, deploymentId);
		const manifest = await this.manifestOf(deployment);
		const rows = await this.entityManager.find(TemplateDeploymentSecret, {
			deploymentId: deployment.id,
		});
		const secretIds = new Map(rows.map((row) => [row.inputName, row.secretId]));
		const credentials: TemplateDeploymentCredentialsDto['credentials'] = [];
		for (const { output, input } of templateCredentialOutputs(manifest)) {
			const secretId = secretIds.get(input.name);
			if (secretId === undefined) continue;
			credentials.push({
				id: output.id,
				label: output.label,
				value: await this.secrets.revealCurrentValue(organizationId, secretId),
				copyable: output.copyable,
			});
		}
		return { credentials };
	}
}
