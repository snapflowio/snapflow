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
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { SecretResourceService } from '../../secrets/services/secret-resource.service';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { VolumeService } from '../../volume/services/volume.service';
import { VolumeProvisioningService } from '../../volume/services/volume-provisioning.service';
import { TemplateDeployment } from '../entities/template-deployment.entity';
import { TemplateDeploymentSecret } from '../entities/template-deployment-secret.entity';
import { TemplateDeploymentVolume } from '../entities/template-deployment-volume.entity';
import { TEMPLATE_SECRET_ORIGIN } from '../enums/template-secret-origin.enum';
import type { TemplateDeleteOperation } from '../types/template-deployment-operation.types';
import { TemplateSandboxControlService } from './template-sandbox-control.service';

const RELEASED_VOLUME_STATES: ReadonlySet<VolumeState> = new Set([
	VolumeState.PENDING_DELETE,
	VolumeState.DELETING,
	VolumeState.DELETED,
]);

const DELETABLE_VOLUME_STATES: ReadonlySet<VolumeState> = new Set([
	VolumeState.READY,
	VolumeState.ERROR,
]);

@Injectable()
export class TemplateDeletionRunnerService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: TemplateSandboxControlService,
		private readonly secrets: SecretResourceService,
		private readonly volumes: VolumeService,
		private readonly volumeProvisioning: VolumeProvisioningService
	) {}

	async runDelete(
		deployment: TemplateDeployment,
		operation: TemplateDeleteOperation,
		sandbox: Sandbox
	): Promise<void> {
		if (sandbox.state !== SandboxState.DESTROYED) {
			await this.sandboxes.retire(sandbox);
			return;
		}
		if (operation.deleteData && !(await this.releaseVolumes(deployment))) {
			return;
		}
		await this.entityManager.transactional(async (manager) => {
			const generated = operation.deleteData
				? await manager.find(TemplateDeploymentSecret, {
						deploymentId: deployment.id,
						origin: TEMPLATE_SECRET_ORIGIN.GENERATED,
					})
				: [];
			await manager.nativeDelete(TemplateDeployment, { id: deployment.id });
			for (const { secretId } of generated) {
				const secret = await this.secrets.findOne(
					deployment.organizationId,
					secretId
				);
				await this.secrets.delete(
					deployment.organizationId,
					secretId,
					secret.resourceVersion
				);
			}
		});
	}

	private async releaseVolumes(
		deployment: TemplateDeployment
	): Promise<boolean> {
		const rows = await this.entityManager.find(TemplateDeploymentVolume, {
			deploymentId: deployment.id,
		});
		let released = true;
		for (const { volumeId } of rows) {
			const volume = await this.volumes.findOne(
				deployment.organizationId,
				volumeId
			);
			if (RELEASED_VOLUME_STATES.has(volume.state)) continue;
			if (
				!DELETABLE_VOLUME_STATES.has(volume.state) ||
				volume.activeAttachmentId
			) {
				released = false;
				continue;
			}
			await this.volumeProvisioning.delete(volumeId);
		}
		return released;
	}
}
