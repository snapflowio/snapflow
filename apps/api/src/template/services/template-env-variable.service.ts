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
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateEnvVariableRequest } from '@snapflow/schemas/template/schemas/template-requests.schema';
import {
	overriddenTemplateEnvNames,
	templateManifestEnvNames,
} from '@snapflow/schemas/template/utils/template-env-variable.util';
import { SecretResourceService } from '../../secrets/services/secret-resource.service';
import {
	TEMPLATE_ENV_SECRET,
	TEMPLATE_SLUG,
} from '../constants/template-deployment.constants';
import { TemplateDeploymentEnvVariable } from '../entities/template-deployment-env-variable.entity';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';
import type { TemplateProvisioningTarget } from '../types/template-provisioning.types';
import type { TemplateEnvVariableRow } from '../utils/template-env-variable.util';
import { randomTemplateString } from '../utils/template-generated-secret.util';
import { templateResourceName } from '../utils/template-slug.util';

function invalid(message: string): TemplateUnprocessableException {
	return new TemplateUnprocessableException(
		TemplateErrorCode.ENV_INVALID,
		message
	);
}

function requiredValue(variable: TemplateEnvVariableRequest): string {
	if (variable.value === undefined) {
		throw invalid(`Set a value for the variable ${variable.name}.`);
	}
	return variable.value;
}

@Injectable()
export class TemplateEnvVariableService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly secrets: SecretResourceService
	) {}

	find(
		deploymentId: string,
		manager: EntityManager = this.entityManager
	): Promise<TemplateDeploymentEnvVariable[]> {
		return manager.find(
			TemplateDeploymentEnvVariable,
			{ deploymentId },
			{ orderBy: { name: 'ASC' } }
		);
	}

	assertAllowed(
		manifest: Pick<TemplateManifest, 'runtime'>,
		names: readonly string[]
	): void {
		const overridden = overriddenTemplateEnvNames(
			templateManifestEnvNames(manifest),
			names
		);
		if (overridden.length > 0) {
			throw invalid(
				`The template already sets ${overridden.join(', ')}. Remove or rename these variables.`
			);
		}
	}

	async provision(
		manager: EntityManager,
		target: TemplateProvisioningTarget,
		requested: readonly TemplateEnvVariableRequest[],
		existing: readonly TemplateEnvVariableRow[]
	): Promise<TemplateEnvVariableRow[]> {
		const current = new Map(existing.map((row) => [row.name, row]));
		const rows: TemplateEnvVariableRow[] = [];
		for (const variable of requested) {
			rows.push({
				name: variable.name,
				...(variable.secret
					? {
							value: null,
							secretId: await this.secretFor(
								manager,
								target,
								variable,
								current.get(variable.name)?.secretId ?? null
							),
						}
					: { value: requiredValue(variable), secretId: null }),
			});
		}
		return rows;
	}

	async replaceRows(
		manager: EntityManager,
		deploymentId: string,
		rows: readonly TemplateEnvVariableRow[]
	): Promise<void> {
		await manager.nativeDelete(TemplateDeploymentEnvVariable, {
			deploymentId,
		});
		this.persistRows(manager, deploymentId, rows);
	}

	persistRows(
		manager: EntityManager,
		deploymentId: string,
		rows: readonly TemplateEnvVariableRow[]
	): void {
		for (const row of rows) {
			manager.persist(
				manager.create(TemplateDeploymentEnvVariable, {
					deploymentId,
					...row,
				})
			);
		}
	}

	private async secretFor(
		manager: EntityManager,
		target: TemplateProvisioningTarget,
		variable: TemplateEnvVariableRequest,
		secretId: string | null
	): Promise<string> {
		if (secretId !== null) {
			if (variable.value !== undefined) {
				await this.secrets.createVersion(
					target.organizationId,
					secretId,
					target.principal,
					{ value: variable.value },
					manager
				);
			}
			return secretId;
		}
		const secret = await this.secrets.create(
			target.organizationId,
			target.principal,
			{
				name: templateResourceName(
					target.slug,
					[
						TEMPLATE_ENV_SECRET.nameSegment,
						randomTemplateString(
							TEMPLATE_SLUG.suffixAlphabet,
							TEMPLATE_ENV_SECRET.suffixLength
						),
					].join(TEMPLATE_SLUG.separator)
				),
				description: `Environment variable ${variable.name} of the template deployment ${target.slug}`,
				value: requiredValue(variable),
			},
			manager
		);
		return secret.id;
	}
}
