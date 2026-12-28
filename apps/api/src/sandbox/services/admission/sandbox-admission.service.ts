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
import type { EnvironmentTarget } from '../../../organization/queries/environment-target.query';
import { workloadSecretEnvelope } from '../../../secrets/queries/secret-binding.query';
import { SecretService } from '../../../secrets/services/secret.service';
import { WorkloadSecretEnvCipher } from '../../../secrets/services/workload-secret-env-cipher.service';
import type { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import type { WorkloadDefinition } from '../../../workload/services/admission/workload-admission.service';
import type { CreateSandboxDto } from '../../dto/create-sandbox.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import {
	resolveAutoArchiveInterval,
	resolveAutoStopInterval,
	resolveModeAutoDeleteInterval,
} from '../../utils/runtime/sandbox-interval.util';
import { requireCustomerLabels } from '../../utils/sandbox-labels.util';
import type { SandboxVariables } from './sandbox-variable.service';

export interface SandboxCreation {
	dto: CreateSandboxDto;
	organizationId: string;
	principal: HumanPrincipal;
	callerAddress: string | undefined;
	environment: EnvironmentTarget | null;
	variables: SandboxVariables;
}

type SandboxSettingsInput = Pick<
	CreateSandboxDto,
	| 'labels'
	| 'autoStopInterval'
	| 'autoArchiveInterval'
	| 'autoDeleteInterval'
	| 'joinEnvironmentNetwork'
> &
	Pick<SandboxCreation, 'environment'> &
	Pick<Sandbox, 'usesSecrets'>;

export function sandboxWorkloadDefinition(
	dto: CreateSandboxDto,
	organizationId: string
): WorkloadDefinition {
	return {
		ownerKind: WorkloadOwnerKind.SANDBOX,
		organizationId,
		name: dto.name,
		mode: dto.mode,
		capabilities: dto.capabilities,
		osUser: dto.user ?? null,
		env: dto.env ?? {},
		processSettings: dto.workload ?? null,
		cpuClass: dto.cpuClass,
		networkBlockAll: dto.networkBlockAll,
		networkAllowList: dto.networkAllowList,
		domainAllowList: dto.domainAllowList,
		egressBandwidthBps: dto.egressBandwidthBps,
	};
}

@Injectable()
export class SandboxAdmissionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly secretService: SecretService,
		private readonly envCipher: WorkloadSecretEnvCipher
	) {}

	sealVariables(
		workload: Workload,
		{ variables }: Pick<SandboxCreation, 'variables'>
	): void {
		workload.encryptedSecretEnv = this.envCipher.seal(
			workload,
			variables.values
		);
	}

	async copyVariables(source: Workload, target: Workload): Promise<void> {
		target.encryptedSecretEnv = this.envCipher.seal(
			target,
			this.envCipher.open(
				source,
				await workloadSecretEnvelope(this.entityManager, source.id)
			)
		);
	}

	async persistCreated(
		manager: EntityManager,
		workload: Workload,
		{ dto, environment, organizationId, principal, variables }: SandboxCreation
	): Promise<void> {
		await this.persistSandbox(manager, workload, {
			...dto,
			environment,
			usesSecrets: variables.usesSecrets || Boolean(dto.secretEnv?.length),
		});
		await this.secretService.bindToSandbox(
			manager,
			organizationId,
			workload.id,
			workload.env,
			dto.secretEnv,
			principal
		);
	}

	async persistSandbox(
		manager: EntityManager,
		workload: Workload,
		settings: SandboxSettingsInput
	): Promise<Sandbox> {
		const sandbox = new Sandbox(workload);
		sandbox.labels = requireCustomerLabels(settings.labels ?? {});
		sandbox.environmentId = settings.environment?.id ?? null;
		sandbox.environment = settings.environment;
		sandbox.joinEnvironmentNetwork = settings.joinEnvironmentNetwork ?? false;
		sandbox.usesSecrets = settings.usesSecrets;
		if (settings.autoStopInterval !== undefined) {
			sandbox.autoStopInterval = resolveAutoStopInterval(
				settings.autoStopInterval
			);
		}
		if (settings.autoArchiveInterval !== undefined) {
			sandbox.autoArchiveInterval = resolveAutoArchiveInterval(
				settings.autoArchiveInterval
			);
		}
		sandbox.autoDeleteInterval = resolveModeAutoDeleteInterval(
			workload.mode,
			settings.autoDeleteInterval
		);
		manager.persist(sandbox);
		await manager.flush();
		return sandbox;
	}
}
