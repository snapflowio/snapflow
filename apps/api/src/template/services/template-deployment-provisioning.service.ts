/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isDeepStrictEqual } from 'node:util';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import {
	isTemplateConfidentialInput,
	type TemplateConfidentialInput,
} from '@snapflow/schemas/template/utils/template-input.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import type { ExposureDto } from '../../networking/dto/exposure.dto';
import { DeploymentAddressService } from '../../networking/services/exposure/deployment-address.service';
import { ExposureService } from '../../networking/services/exposure/exposure.service';
import { ExposureProvisioningService } from '../../networking/services/exposure/exposure-provisioning.service';
import { assertPublicIngressAllowed } from '../../networking/utils/exposure/exposure-policy.util';
import { isSecurePublicOrigin } from '../../networking/utils/exposure/platform-exposure-url.util';
import { SecretResourceService } from '../../secrets/services/secret-resource.service';
import { SettingsService } from '../../settings/services/settings.service';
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
import {
	templateAddressExposure,
	templateCreateExposure,
	templateExposureGroups,
	templateExposurePolicy,
} from '../utils/template-exposure.util';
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
	private readonly forceHttps: boolean;

	constructor(
		private readonly secrets: SecretResourceService,
		private readonly volumes: VolumeProvisioningService,
		private readonly exposureProvisioning: ExposureProvisioningService,
		private readonly exposureService: ExposureService,
		private readonly addresses: DeploymentAddressService,
		private readonly settings: SettingsService,
		config: TypedConfigService
	) {
		this.forceHttps = isSecurePublicOrigin(
			config.getOrThrow('networking.edgePublicOrigin')
		);
	}

	async assertPublicIngress(
		published: readonly TemplateExposure[]
	): Promise<void> {
		const { publicIngressEnabled } = await this.settings.get();
		for (const exposure of published) {
			assertPublicIngressAllowed(
				templateExposurePolicy(exposure, this.forceHttps),
				publicIngressEnabled
			);
		}
	}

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

	async provisionExposures(
		manager: EntityManager,
		target: Pick<TemplateProvisioningTarget, 'organizationId' | 'slug'>,
		sandboxId: string,
		published: readonly TemplateExposure[]
	): Promise<ExposureDto[]> {
		const created = await this.createExposures(
			target.organizationId,
			sandboxId,
			published,
			manager
		);
		await this.ensureAddress(manager, target, published, created);
		return created;
	}

	async reconcileExposures(
		manager: EntityManager,
		target: Pick<TemplateProvisioningTarget, 'organizationId' | 'slug'>,
		sandboxId: string,
		published: readonly TemplateExposure[]
	): Promise<void> {
		const { organizationId } = target;
		const current = (
			await this.exposureService.findAll(organizationId, sandboxId)
		).filter((exposure) => exposure.systemService === undefined);
		const desired = new Set(published.map(({ name }) => name));
		for (const exposure of current) {
			if (!desired.has(exposure.name)) {
				await this.exposureService.remove(
					organizationId,
					sandboxId,
					exposure.id
				);
			}
		}
		const byName = new Map(
			current.map((exposure) => [exposure.name, exposure])
		);
		const missing: TemplateExposure[] = [];
		for (const exposure of published) {
			const existing = byName.get(exposure.name);
			if (!existing) {
				missing.push(exposure);
				continue;
			}
			const wanted = templateCreateExposure(exposure, this.forceHttps);
			if (
				existing.targetPort !== wanted.targetPort ||
				!isDeepStrictEqual(existing.policy, wanted.policy)
			) {
				await this.exposureService.update(
					organizationId,
					sandboxId,
					existing.id,
					{
						targetPort: wanted.targetPort,
						policy: wanted.policy,
					}
				);
			}
		}
		const created = await this.createExposures(
			organizationId,
			sandboxId,
			missing,
			manager
		);
		await this.ensureAddress(manager, target, published, created);
	}

	private async createExposures(
		organizationId: string,
		sandboxId: string,
		exposures: readonly TemplateExposure[],
		manager: EntityManager
	): Promise<ExposureDto[]> {
		const created: ExposureDto[] = [];
		for (const group of templateExposureGroups(exposures)) {
			const inputs = group.map((exposure) =>
				templateCreateExposure(exposure, this.forceHttps)
			);
			if (group[0]?.portBlock === undefined) {
				for (const input of inputs) {
					created.push(
						await this.exposureProvisioning.create(
							organizationId,
							sandboxId,
							input,
							manager
						)
					);
				}
				continue;
			}
			created.push(
				...(await this.exposureProvisioning.createPortBlock(
					organizationId,
					sandboxId,
					inputs,
					manager
				))
			);
		}
		return created;
	}

	private async ensureAddress(
		manager: EntityManager,
		target: Pick<TemplateProvisioningTarget, 'organizationId' | 'slug'>,
		published: readonly TemplateExposure[],
		created: readonly ExposureDto[]
	): Promise<void> {
		const addressed = templateAddressExposure(published);
		const exposure = created.find(({ name }) => name === addressed?.name);
		if (!exposure) return;
		await this.addresses.create(manager, {
			organizationId: target.organizationId,
			exposureId: exposure.id,
			label: target.slug,
		});
	}
}
