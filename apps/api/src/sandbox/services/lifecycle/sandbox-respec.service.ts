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
import type { HumanPrincipal } from '../../../common/types/platform-principal.types';
import type { SecretBindingDto } from '../../../secrets/dto/secret.dto';
import { SecretService } from '../../../secrets/services/secret.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import type { ResizeSandboxDto } from '../../dto/resize-sandbox.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { SandboxNotPlacedException } from '../../exceptions/sandbox-not-placed.exception';
import { SandboxNotStoppedException } from '../../exceptions/sandbox-not-stopped.exception';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { SandboxRepository } from '../../repositories/sandbox.repository';
import { requestedResources } from '../../utils/runtime/requested-resources.util';
import { SandboxService } from '../sandbox/sandbox.service';
import { SandboxQuotaService } from '../sandbox/sandbox-quota.service';
import { SandboxRuntimeOperationService } from '../sandbox/sandbox-runtime-operation.service';
import { SandboxRuntimeSpecService } from '../sandbox/sandbox-runtime-spec.service';

export interface SandboxSecretRebinding {
	bindings: SecretBindingDto[];
	principal: HumanPrincipal;
}

export type SandboxRespec = Partial<
	Pick<Sandbox, 'sourceImage' | 'env' | 'workload' | 'entrypoint'>
> & {
	resources?: ResizeSandboxDto;
	secretBindings?: SandboxSecretRebinding;
};

function assertRespecable(sandbox: Sandbox): void {
	if (
		sandbox.isErrored() ||
		sandbox.state !== SandboxState.STOPPED ||
		sandbox.desiredState !== SandboxDesiredState.STOPPED
	) {
		throw new SandboxNotStoppedException();
	}
	if (sandbox.pending || sandbox.backupState === BackupState.IN_PROGRESS) {
		throw new StateChangeInProgressException();
	}
	if (!sandbox.machineId || sandbox.runtimeLifecycle === null) {
		throw new SandboxNotPlacedException();
	}
}

function respecChanges(
	sandbox: Sandbox,
	respec: SandboxRespec
): Partial<Sandbox> {
	return {
		...(respec.sourceImage !== undefined && {
			sourceImage: respec.sourceImage,
			snapshot: null,
			buildInfo: null,
		}),
		...(respec.env !== undefined && { env: respec.env }),
		...(respec.workload !== undefined && { workload: respec.workload }),
		...(respec.entrypoint !== undefined && { entrypoint: respec.entrypoint }),
		...(respec.resources && requestedResources(sandbox, respec.resources)),
		...Sandbox.getBackupStateUpdate(BackupState.NONE),
	};
}

@Injectable()
export class SandboxRespecService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly sandboxRepository: SandboxRepository,
		private readonly runtimeSpecs: SandboxRuntimeSpecService,
		private readonly runtimeOperations: SandboxRuntimeOperationService,
		private readonly quota: SandboxQuotaService,
		private readonly secretService: SecretService
	) {}

	async respec(
		sandboxId: string,
		organizationId: string,
		respec: SandboxRespec
	): Promise<Sandbox> {
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxId,
			organizationId
		);
		assertRespecable(sandbox);
		await this.entityManager.populate(sandbox, ['buildInfo']);

		const changes = respecChanges(sandbox, respec);
		const quotaRequest = respec.resources
			? await this.runtimeOperations.admitResources(sandbox, {
					cpu: changes.cpu ?? sandbox.cpu,
					mem: changes.mem ?? sandbox.mem,
					disk: changes.disk ?? sandbox.disk,
				})
			: null;
		const runtimeIntent = await this.runtimeSpecs.respecIntent(
			sandbox,
			changes
		);

		return this.entityManager.transactional(async (manager) => {
			if (quotaRequest) {
				await this.quota.validateOrganizationQuotas(manager, quotaRequest);
			}
			const updated = await this.sandboxRepository.updateWhere(sandbox.id, {
				updateData: changes,
				whereCondition: {
					state: SandboxState.STOPPED,
					desiredState: SandboxDesiredState.STOPPED,
					pending: false,
					specGeneration: sandbox.specGeneration,
				},
				runtimeIntent,
				replacePlacement: true,
			});
			if (respec.secretBindings) {
				await this.rebindSecrets(
					manager,
					organizationId,
					sandbox.id,
					respec.secretBindings
				);
			}
			return updated;
		});
	}

	private async rebindSecrets(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string,
		rebinding: SandboxSecretRebinding
	): Promise<void> {
		const { resourceVersion } = await this.secretService.getSandboxBindings(
			organizationId,
			sandboxId
		);
		await this.secretService.replaceSandboxBindings(
			manager,
			organizationId,
			sandboxId,
			resourceVersion,
			{ bindings: rebinding.bindings },
			rebinding.principal
		);
	}
}
