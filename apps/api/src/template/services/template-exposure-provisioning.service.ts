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
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplatePublicPorts } from '@snapflow/schemas/template/schemas/template-requests.schema';
import { templatePortBlockMembers } from '@snapflow/schemas/template/utils/template-public-port.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import type { ExposureDto } from '../../networking/dto/exposure.dto';
import { DeploymentAddressService } from '../../networking/services/exposure/deployment-address.service';
import { ExposureService } from '../../networking/services/exposure/exposure.service';
import { ExposureProvisioningService } from '../../networking/services/exposure/exposure-provisioning.service';
import { PublicPortReservationService } from '../../networking/services/exposure/public-port-reservation.service';
import { assertPublicIngressAllowed } from '../../networking/utils/exposure/exposure-policy.util';
import { isSecurePublicOrigin } from '../../networking/utils/exposure/platform-exposure-url.util';
import { SettingsService } from '../../settings/services/settings.service';
import type { TemplateProvisioningTarget } from '../types/template-provisioning.types';
import {
	templateAddressExposure,
	templateCreateExposure,
	templateExposureGroups,
	templateExposurePolicy,
} from '../utils/template-exposure.util';
import { templatePinnedPublicPort } from '../utils/template-public-port.util';

type ExposureTarget = Pick<
	TemplateProvisioningTarget,
	'organizationId' | 'slug'
>;

export interface TemplateExposurePlan {
	readonly manifest: Pick<TemplateManifest, 'exposures'>;
	readonly published: readonly TemplateExposure[];
	readonly publicPorts: TemplatePublicPorts;
}

@Injectable()
export class TemplateExposureProvisioningService {
	private readonly forceHttps: boolean;

	constructor(
		private readonly exposureProvisioning: ExposureProvisioningService,
		private readonly exposureService: ExposureService,
		private readonly reservations: PublicPortReservationService,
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

	async provisionExposures(
		manager: EntityManager,
		target: ExposureTarget,
		sandboxId: string,
		plan: TemplateExposurePlan
	): Promise<ExposureDto[]> {
		const created = await this.createExposures(
			manager,
			target.organizationId,
			sandboxId,
			plan,
			plan.published
		);
		await this.ensureAddress(manager, target, plan.published, created);
		return created;
	}

	async reconcileExposures(
		manager: EntityManager,
		target: ExposureTarget,
		sandboxId: string,
		plan: TemplateExposurePlan
	): Promise<void> {
		const { organizationId } = target;
		const current = (
			await this.exposureService.findAll(organizationId, sandboxId)
		).filter((exposure) => exposure.systemService === undefined);
		const desired = new Set(plan.published.map(({ name }) => name));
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
		for (const exposure of plan.published) {
			const existing = byName.get(exposure.name);
			if (!existing) {
				missing.push(exposure);
				continue;
			}
			const wanted = this.createInput(exposure, plan);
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
		await this.repinExisting(manager, organizationId, plan, byName);
		const created = await this.createExposures(
			manager,
			organizationId,
			sandboxId,
			plan,
			missing
		);
		await this.ensureAddress(manager, target, plan.published, created);
	}

	private createInput(exposure: TemplateExposure, plan: TemplateExposurePlan) {
		return templateCreateExposure(
			exposure,
			this.forceHttps,
			templatePinnedPublicPort(exposure, plan.manifest, plan.publicPorts) !==
				undefined
		);
	}

	private async repinExisting(
		manager: EntityManager,
		organizationId: string,
		plan: TemplateExposurePlan,
		existing: ReadonlyMap<string, ExposureDto>
	): Promise<void> {
		for (const [name, publicPort] of Object.entries(plan.publicPorts)) {
			const lead = existing.get(name);
			const exposure = plan.published.find(
				(candidate) => candidate.name === name
			);
			if (!lead || !exposure) continue;
			const reservation = await this.reservations.findForExposure(
				manager,
				lead.id
			);
			if (reservation?.port === publicPort) continue;
			const memberIds = templatePortBlockMembers(
				exposure,
				plan.manifest.exposures
			).flatMap((member) => {
				const id = existing.get(member.name)?.id;
				return id === undefined ? [] : [id];
			});
			await this.exposureProvisioning.repinPublicPort(
				manager,
				organizationId,
				memberIds,
				publicPort
			);
		}
	}

	private async createExposures(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string,
		plan: TemplateExposurePlan,
		exposures: readonly TemplateExposure[]
	): Promise<ExposureDto[]> {
		const created: ExposureDto[] = [];
		for (const group of templateExposureGroups(exposures)) {
			const [first] = group;
			if (first === undefined) continue;
			const inputs = group.map((exposure) => this.createInput(exposure, plan));
			const publicPort = templatePinnedPublicPort(
				first,
				plan.manifest,
				plan.publicPorts
			);
			if (first.portBlock === undefined) {
				for (const input of inputs) {
					created.push(
						await this.exposureProvisioning.create(
							organizationId,
							sandboxId,
							input,
							manager,
							publicPort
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
					manager,
					publicPort
				))
			);
		}
		return created;
	}

	private async ensureAddress(
		manager: EntityManager,
		target: ExposureTarget,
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
