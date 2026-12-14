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
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import {
	isTemplateConfidentialInput,
	type TemplateConfidentialInput,
} from '@snapflow/schemas/template/utils/template-input.util';
import { SecretResourceService } from '../../secrets/services/secret-resource.service';
import { VolumeProvisioningService } from '../../volume/services/volume-provisioning.service';
import { TemplateDeploymentSecret } from '../entities/template-deployment-secret.entity';
import {
	TEMPLATE_SECRET_ORIGIN,
	type TemplateSecretOrigin,
} from '../enums/template-secret-origin.enum';
import type {
	TemplateProvisionedSecret,
	TemplateProvisionedVolume,
	TemplateProvisioningTarget,
} from '../types/template-provisioning.types';
import { generateTemplateSecret } from '../utils/template-generated-secret.util';
import { templateResourceName } from '../utils/template-slug.util';

function secretOrigin(input: TemplateConfidentialInput): TemplateSecretOrigin {
	return input.kind === TEMPLATE_INPUT_KIND.GENERATED
		? TEMPLATE_SECRET_ORIGIN.GENERATED
		: TEMPLATE_SECRET_ORIGIN.USER;
}

function secretValue(
	input: TemplateConfidentialInput,
	values: TemplateInputValues
): string | undefined {
	if (input.kind === TEMPLATE_INPUT_KIND.GENERATED) {
		return generateTemplateSecret(input);
	}
	const value = values[input.name];
	return typeof value === 'string' ? value : undefined;
}

@Injectable()
export class TemplateDeploymentProvisioningService {
	constructor(
		private readonly secrets: SecretResourceService,
		private readonly volumes: VolumeProvisioningService
	) {}

	async provisionSecrets(
		manager: EntityManager,
		target: TemplateProvisioningTarget,
		manifest: Pick<TemplateManifest, 'inputs'>,
		values: TemplateInputValues,
		existing: ReadonlyMap<string, string>
	): Promise<TemplateProvisionedSecret[]> {
		const created: TemplateProvisionedSecret[] = [];
		for (const input of manifest.inputs) {
			if (!isTemplateConfidentialInput(input)) continue;
			const secretId = existing.get(input.name);
			if (secretId !== undefined) {
				const value = values[input.name];
				if (
					input.kind === TEMPLATE_INPUT_KIND.SECRET &&
					typeof value === 'string'
				) {
					await this.secrets.createVersion(
						target.organizationId,
						secretId,
						target.principal,
						{ value },
						manager
					);
				}
				continue;
			}
			const value = secretValue(input, values);
			if (value === undefined) continue;
			const secret = await this.secrets.create(
				target.organizationId,
				target.principal,
				{
					name: templateResourceName(target.slug, input.name),
					description: `${input.label} of the template deployment ${target.slug}`,
					value,
				},
				manager
			);
			created.push({
				inputName: input.name,
				secretId: secret.id,
				origin: secretOrigin(input),
			});
		}
		return created;
	}

	persistSecretRows(
		manager: EntityManager,
		deploymentId: string,
		secrets: readonly TemplateProvisionedSecret[]
	): void {
		for (const secret of secrets) {
			manager.persist(
				manager.create(TemplateDeploymentSecret, {
					deploymentId,
					inputName: secret.inputName,
					secretId: secret.secretId,
					origin: secret.origin,
				})
			);
		}
	}

	async provisionVolumes(
		manager: EntityManager,
		target: TemplateProvisioningTarget,
		manifest: Pick<TemplateManifest, 'volumes'>,
		sizes: ReadonlyMap<string, number>
	): Promise<TemplateProvisionedVolume[]> {
		const provisioned: TemplateProvisionedVolume[] = [];
		for (const volume of manifest.volumes) {
			const created = await this.volumes.create(
				target.organizationId,
				{
					name: templateResourceName(target.slug, volume.name),
					sizeGiB: sizes.get(volume.name) ?? volume.sizeGiB.default,
					backupEnabled: volume.backup,
				},
				manager
			);
			provisioned.push({
				name: volume.name,
				volumeId: created.id,
				mountPath: volume.mountPath,
			});
		}
		await manager.flush();
		return provisioned;
	}
}
