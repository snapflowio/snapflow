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
import { createDomainSchema } from '../../domain/dto/domain.dto';
import { DomainService } from '../../domain/services/domain.service';
import { EnvironmentService } from '../../environment/services/environment.service';
import { type ProjectScope } from '../../organization/utils/project-scope.util';
import { Service } from '../../service/entities/service.entity';
import { ServiceEnvironmentNetworkService } from '../../service/services/configuration/service-environment-network.service';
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
	ApplicationSecrets,
	CreateApplicationDto,
	SaveApplicationEnvironmentDto,
	UpdateApplicationDto,
} from '../dto/application.dto';
import { PREVIEW_SETTING_FIELDS } from '../dto/application-preview.dto';
import { Application } from '../entities/application.entity';
import { ApplicationNotFoundException } from '../exceptions/application-not-found.exception';

export interface ApplicationRecord {
	service: Service;
	application: Application;
}

const SERVICE_FIELDS = [
	'gpu',
	'gpuType',
	'interruptible',
	'replicas',
	'command',
	'preDeployCommand',
	'postDeployCommand',
	'autoDeploy',
] as const satisfies readonly (keyof UpdateApplicationDto & keyof Service)[];

const APPLICATION_FIELDS = [
	'triggerType',
	'cancelPreviousDeployments',
	'rollbackActive',
	...PREVIEW_SETTING_FIELDS,
] as const satisfies readonly (keyof UpdateApplicationDto &
	keyof Application)[];

const APPLICATION_SECRETS = [
	{
		name: 'buildArgs',
		expected: 'expectedBuildArgs',
		column: 'encryptedBuildArgs',
		field: ServiceSecretField.BUILD_ARGS,
	},
	{
		name: 'buildSecrets',
		expected: 'expectedBuildSecrets',
		column: 'encryptedBuildSecrets',
		field: ServiceSecretField.BUILD_SECRETS,
	},
	{
		name: 'previewEnv',
		expected: 'expectedPreviewEnv',
		column: 'encryptedPreviewEnv',
		field: ServiceSecretField.PREVIEW_ENV,
	},
	{
		name: 'previewBuildArgs',
		expected: 'expectedPreviewBuildArgs',
		column: 'encryptedPreviewBuildArgs',
		field: ServiceSecretField.PREVIEW_BUILD_ARGS,
	},
	{
		name: 'previewBuildSecrets',
		expected: 'expectedPreviewBuildSecrets',
		column: 'encryptedPreviewBuildSecrets',
		field: ServiceSecretField.PREVIEW_BUILD_SECRETS,
	},
] as const satisfies readonly {
	name: keyof ApplicationSecrets;
	expected: keyof SaveApplicationEnvironmentDto;
	column: keyof Application;
	field: ServiceSecretField;
}[];

@Injectable()
export class ApplicationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly settings: ServiceSettingsService,
		private readonly environments: EnvironmentService,
		private readonly cipher: ServiceSecretCipher,
		private readonly environmentNetwork: ServiceEnvironmentNetworkService,
		private readonly domains: DomainService
	) {}

	create(
		organizationId: string,
		createdBy: string,
		input: CreateApplicationDto,
		scope: ProjectScope
	): Promise<ApplicationRecord> {
		return this.entityManager.transactional(async (manager) => {
			const environment = await this.environments.requireInScope(
				manager,
				organizationId,
				input.environmentId,
				scope
			);
			const record = await this.add(
				manager,
				{
					environment,
					appName: buildAppName(input.appName ?? input.name),
					createdBy,
				},
				input
			);
			if (input.generateDomain) {
				await this.addPlatformDomain(record.service);
			}
			return record;
		});
	}

	private async addPlatformDomain({
		id,
		organizationId,
	}: Service): Promise<void> {
		const host = await this.domains.generate(organizationId, id);
		await this.domains.add(
			organizationId,
			id,
			createDomainSchema.parse({ host }),
			true
		);
	}

	async add(
		manager: EntityManager,
		target: ServiceCreationTarget,
		input: Pick<CreateApplicationDto, 'name' | 'description'>
	): Promise<ApplicationRecord> {
		const service = await this.services.create(manager, {
			...target,
			kind: ServiceKind.APPLICATION,
			name: input.name,
			description: input.description ?? null,
		});
		const application = new Application();
		application.service = service;
		await manager.persist(application).flush();
		return { service, application };
	}

	findOne(
		organizationId: string,
		applicationId: string
	): Promise<ApplicationRecord> {
		return this.require(this.entityManager, organizationId, applicationId);
	}

	update(
		organizationId: string,
		applicationId: string,
		input: UpdateApplicationDto
	): Promise<ApplicationRecord> {
		return this.mutate(
			organizationId,
			applicationId,
			async (record, manager) => {
				const { service, application } = record;
				const { previewJoinsEnvironmentNetwork } = application;
				await this.settings.apply(manager, service, input);
				for (const field of SERVICE_FIELDS) {
					if (input[field] !== undefined) {
						Object.assign(service, { [field]: input[field] });
					}
				}
				for (const field of APPLICATION_FIELDS) {
					if (input[field] !== undefined) {
						Object.assign(application, { [field]: input[field] });
					}
				}
				if (
					application.previewJoinsEnvironmentNetwork !==
					previewJoinsEnvironmentNetwork
				) {
					await this.environmentNetwork.reconcile(manager, service.id);
				}
			}
		);
	}

	saveEnvironment(
		organizationId: string,
		applicationId: string,
		input: SaveApplicationEnvironmentDto
	): Promise<ApplicationRecord> {
		return this.mutate(organizationId, applicationId, (record) => {
			const { service, application } = record;
			const stored = this.secrets(record);
			assertEnvUnchanged(stored.env, input.expectedEnv);
			if (input.env !== undefined) {
				service.encryptedEnv = this.cipher.seal(
					service,
					ServiceSecretField.ENV,
					input.env
				);
			}
			for (const { name, expected, column, field } of APPLICATION_SECRETS) {
				assertEnvUnchanged(stored[name], input[expected]);
				const value = input[name];
				if (value !== undefined) {
					application[column] = this.cipher.seal(service, field, value);
				}
			}
			if (input.createEnvFile !== undefined) {
				application.createEnvFile = input.createEnvFile;
			}
		});
	}

	secrets({ service, application }: ApplicationRecord): ApplicationSecrets {
		return {
			env: this.cipher.open(
				service,
				ServiceSecretField.ENV,
				service.encryptedEnv
			),
			buildArgs: this.cipher.open(
				service,
				ServiceSecretField.BUILD_ARGS,
				application.encryptedBuildArgs
			),
			buildSecrets: this.cipher.open(
				service,
				ServiceSecretField.BUILD_SECRETS,
				application.encryptedBuildSecrets
			),
			previewEnv: this.cipher.open(
				service,
				ServiceSecretField.PREVIEW_ENV,
				application.encryptedPreviewEnv
			),
			previewBuildArgs: this.cipher.open(
				service,
				ServiceSecretField.PREVIEW_BUILD_ARGS,
				application.encryptedPreviewBuildArgs
			),
			previewBuildSecrets: this.cipher.open(
				service,
				ServiceSecretField.PREVIEW_BUILD_SECRETS,
				application.encryptedPreviewBuildSecrets
			),
		};
	}

	mutate(
		organizationId: string,
		applicationId: string,
		change: (
			record: ApplicationRecord,
			manager: EntityManager
		) => void | Promise<void>
	): Promise<ApplicationRecord> {
		return this.entityManager.transactional(async (manager) => {
			const record = await this.require(
				manager,
				organizationId,
				applicationId,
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
		applicationId: string,
		lockMode?: LockMode
	): Promise<ApplicationRecord> {
		const service = await this.services.require(
			manager,
			organizationId,
			applicationId,
			lockMode
		);
		const application = await manager.findOne(Application, {
			service: service.id,
		});
		if (!application) throw new ApplicationNotFoundException();
		return { service, application };
	}
}
