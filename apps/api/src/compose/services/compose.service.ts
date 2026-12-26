/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { EnvironmentService } from '../../environment/services/environment.service';
import { type ProjectScope } from '../../organization/utils/project-scope.util';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceSettingsService } from '../../service/services/configuration/service-settings.service';
import {
	type ServiceCreationTarget,
	ServiceService,
} from '../../service/services/service.service';
import { assertEnvUnchanged } from '../../service/utils/env/expected-env.util';
import { buildAppName } from '../../service/utils/naming/app-name.util';
import { serviceUpdatedWebhook } from '../../service/utils/service-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import type {
	CreateComposeDto,
	SaveComposeEnvironmentDto,
	UpdateComposeDto,
} from '../dto/compose.dto';
import { Compose } from '../entities/compose.entity';
import { ComposeNotFoundException } from '../exceptions/compose-not-found.exception';
import type { ComposeRecord } from '../types/compose-project.types';

const SERVICE_FIELDS = [
	'gpu',
	'gpuType',
	'interruptible',
	'autoDeploy',
] as const;

const COMPOSE_FIELDS = ['triggerType', 'cancelPreviousDeployments'] as const;

@Injectable()
export class ComposeService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly settings: ServiceSettingsService,
		private readonly environments: EnvironmentService,
		private readonly cipher: ServiceSecretCipher
	) {}

	create(
		organizationId: string,
		createdBy: string,
		input: CreateComposeDto,
		scope: ProjectScope
	): Promise<ComposeRecord> {
		return this.entityManager.transactional(async (manager) => {
			const environment = await this.environments.requireInScope(
				manager,
				organizationId,
				input.environmentId,
				scope
			);
			return this.add(
				manager,
				{
					environment,
					appName: buildAppName(input.appName ?? input.name),
					createdBy,
				},
				input
			);
		});
	}

	async add(
		manager: EntityManager,
		target: ServiceCreationTarget,
		input: Pick<CreateComposeDto, 'name' | 'description'>
	): Promise<ComposeRecord> {
		const service = await this.services.create(manager, {
			...target,
			kind: ServiceKind.COMPOSE,
			name: input.name,
			description: input.description ?? null,
		});
		const compose = new Compose();
		compose.service = service;
		await manager.persist(compose).flush();
		return { service, compose };
	}

	findOne(organizationId: string, composeId: string): Promise<ComposeRecord> {
		return this.require(this.entityManager, organizationId, composeId);
	}

	update(
		organizationId: string,
		composeId: string,
		input: UpdateComposeDto
	): Promise<ComposeRecord> {
		return this.mutate(organizationId, composeId, (record, manager) =>
			this.applySettings(manager, record, input)
		);
	}

	async applySettings(
		manager: EntityManager,
		{ service, compose }: ComposeRecord,
		input: UpdateComposeDto
	): Promise<void> {
		await this.settings.apply(manager, service, input);
		for (const field of SERVICE_FIELDS) {
			if (input[field] !== undefined) {
				Object.assign(service, { [field]: input[field] });
			}
		}
		for (const field of COMPOSE_FIELDS) {
			if (input[field] !== undefined) {
				Object.assign(compose, { [field]: input[field] });
			}
		}
	}

	saveEnvironment(
		organizationId: string,
		composeId: string,
		{ expectedEnv, ...input }: SaveComposeEnvironmentDto
	): Promise<ComposeRecord> {
		return this.mutate(organizationId, composeId, (record) => {
			assertEnvUnchanged(this.environment(record), expectedEnv);
			this.applyEnvironment(record, input);
		});
	}

	applyEnvironment(
		{ service, compose }: ComposeRecord,
		{ env, createEnvFile }: Omit<SaveComposeEnvironmentDto, 'expectedEnv'>
	): void {
		if (env !== undefined) {
			service.encryptedEnv = this.cipher.seal(
				service,
				ServiceSecretField.ENV,
				env
			);
		}
		if (createEnvFile !== undefined) compose.createEnvFile = createEnvFile;
	}

	environment({ service }: ComposeRecord): string {
		return this.cipher.open(
			service,
			ServiceSecretField.ENV,
			service.encryptedEnv
		);
	}

	mutate(
		organizationId: string,
		composeId: string,
		change: (
			record: ComposeRecord,
			manager: EntityManager
		) => void | Promise<void>
	): Promise<ComposeRecord> {
		return this.entityManager.transactional(async (manager) => {
			const record = await this.require(
				manager,
				organizationId,
				composeId,
				LockMode.PESSIMISTIC_WRITE
			);
			await change(record, manager);
			await manager.flush();
			await publishWebhook(manager, serviceUpdatedWebhook(record.service));
			return record;
		});
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		composeId: string,
		lockMode?: LockMode
	): Promise<ComposeRecord> {
		const service = await this.services.require(
			manager,
			organizationId,
			composeId,
			lockMode
		);
		const compose = await manager.findOne(Compose, { service: service.id });
		if (!compose) throw new ComposeNotFoundException();
		return { service, compose };
	}
}
