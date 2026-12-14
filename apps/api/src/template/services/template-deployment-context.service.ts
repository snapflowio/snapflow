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
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { TypedConfigService } from '../../config/services/typed-config.service';
import type { ExposureDto } from '../../networking/dto/exposure.dto';
import { DeploymentAddressService } from '../../networking/services/exposure/deployment-address.service';
import { ExposureService } from '../../networking/services/exposure/exposure.service';
import { PublicPortReservationService } from '../../networking/services/exposure/public-port-reservation.service';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import type { TemplateDeployment } from '../entities/template-deployment.entity';
import { TemplateLicenceAcceptance } from '../entities/template-licence-acceptance.entity';
import type { TemplateValueContext } from '../types/template-value-source.types';
import {
	type TemplateExposureLocation,
	templateDeploymentAddress,
	templateExposureValues,
} from '../utils/template-deployment-values.util';
import {
	publishedTemplateExposures,
	templateAddressExposure,
} from '../utils/template-exposure.util';
import type { TemplateEffectiveResources } from '../utils/template-resources.util';

export interface TemplateDeploymentState {
	readonly deployment: TemplateDeployment;
	readonly manifest: TemplateManifest;
	readonly sandbox: Sandbox;
	readonly published: TemplateExposure[];
	readonly exposures: ExposureDto[];
	readonly reservedPorts: ReadonlyMap<string, number>;
	readonly addressHostname: string | null;
}

export interface TemplateContextInput {
	readonly deployment: Pick<TemplateDeployment, 'id' | 'name' | 'slug'>;
	readonly manifest: TemplateManifest;
	readonly inputs: TemplateValueContext['inputs'];
	readonly sandboxId: string;
	readonly resources: TemplateEffectiveResources;
	readonly reservedPorts: ReadonlyMap<string, number>;
	readonly secretIds?: ReadonlyMap<string, string>;
	readonly acceptedLicences: ReadonlySet<string>;
}

@Injectable()
export class TemplateDeploymentContextService {
	private readonly platformDomain: string;
	private readonly edgePublicOrigin: string;
	private readonly edgePublicIpv4: string | undefined;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: SandboxService,
		private readonly exposureService: ExposureService,
		private readonly reservations: PublicPortReservationService,
		private readonly addresses: DeploymentAddressService,
		config: TypedConfigService
	) {
		this.platformDomain = config.getOrThrow('networking.platformDomain');
		this.edgePublicOrigin = config.getOrThrow('networking.edgePublicOrigin');
		this.edgePublicIpv4 = config.get('networking.edgePublicIpv4');
	}

	addressHostname(
		slug: string,
		published: readonly TemplateExposure[]
	): string | null {
		return templateAddressExposure(published)
			? this.addresses.hostname(slug)
			: null;
	}

	valueContext(input: TemplateContextInput): TemplateValueContext {
		const published = publishedTemplateExposures(input.manifest, input.inputs);
		const addressHostname = this.addressHostname(
			input.deployment.slug,
			published
		);
		const location: TemplateExposureLocation = {
			sandboxId: input.sandboxId,
			platformDomain: this.platformDomain,
			edgePublicOrigin: this.edgePublicOrigin,
			addressHostname,
			reservedPorts: input.reservedPorts,
		};
		const exposures = templateExposureValues(published, location);
		return {
			inputs: input.inputs,
			secretIds: input.secretIds ?? new Map(),
			acceptedLicences: input.acceptedLicences,
			deployment: {
				id: input.deployment.id,
				name: input.deployment.name,
				address: templateDeploymentAddress(
					published,
					exposures,
					addressHostname
				),
			},
			edgePublicIpv4: this.edgePublicIpv4,
			sandboxId: input.sandboxId,
			resources: input.resources,
			exposures,
		};
	}

	async load(
		deployment: TemplateDeployment,
		manifest: TemplateManifest
	): Promise<TemplateDeploymentState> {
		const sandbox = await this.sandboxes.findOne(deployment.sandboxId, true);
		const published = publishedTemplateExposures(manifest, deployment.inputs);
		const exposures =
			sandbox.state === SandboxState.DESTROYED
				? []
				: await this.exposureService.findAll(
						deployment.organizationId,
						sandbox.id
					);
		return {
			deployment,
			manifest,
			sandbox,
			published,
			exposures,
			reservedPorts: await this.reservedPorts(this.entityManager, exposures),
			addressHostname: this.addressHostname(deployment.slug, published),
		};
	}

	async reservedPorts(
		manager: EntityManager,
		exposures: readonly Pick<ExposureDto, 'id' | 'name'>[]
	): Promise<Map<string, number>> {
		if (exposures.length === 0) return new Map();
		const names = new Map(exposures.map(({ id, name }) => [id, name]));
		const reservations = await this.reservations.findForExposures(manager, [
			...names.keys(),
		]);
		return new Map(
			reservations.flatMap(({ exposureId, port }) => {
				const name = names.get(exposureId);
				return name === undefined ? [] : [[name, port] as const];
			})
		);
	}

	async acceptedLicences(deploymentId: string): Promise<Set<string>> {
		const rows = await this.entityManager.find(
			TemplateLicenceAcceptance,
			{ deploymentId },
			{ fields: ['licenceId'] }
		);
		return new Set(rows.map(({ licenceId }) => licenceId));
	}

	stateContext(
		state: TemplateDeploymentState,
		acceptedLicences: ReadonlySet<string>
	): TemplateValueContext {
		const { deployment, sandbox } = state;
		return this.valueContext({
			deployment,
			manifest: state.manifest,
			inputs: deployment.inputs,
			sandboxId: sandbox.id,
			resources: {
				cpu: sandbox.cpu,
				memoryGiB: sandbox.mem,
				diskGiB: sandbox.disk,
				gpu: sandbox.gpu,
			},
			reservedPorts: state.reservedPorts,
			acceptedLicences,
		});
	}
}
