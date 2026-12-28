/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { BuildType } from '@snapflow/schemas/application/enums/build-type.enum';
import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { GitSourceRegistry } from '../../git-source/services/git-source-registry.service';
import {
	gitSourceEntries,
	patchEntries,
} from '../../git-source/utils/git-source-configuration.util';
import type { Service } from '../../service/entities/service.entity';
import type { ServiceConfiguration } from '../../service/schemas/service-configuration.schema';
import { ServiceEnvResolver } from '../../service/services/configuration/service-env-resolver.service';
import { ServicePatchService } from '../../service/services/configuration/service-patch.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import type { OpenedServicePatch } from '../../service/types/service-patch.types';
import {
	keyedEntries,
	settingEntries,
} from '../../service/utils/service-configuration.util';
import { Application } from '../entities/application.entity';
import { effectiveBuildType } from '../utils/application-build-kind.util';
import { activeBuildPath } from '../utils/application-build-path.util';

@Injectable()
export class ApplicationSourceService implements OnModuleInit {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly kinds: ServiceKindRegistry,
		private readonly gitSources: GitSourceRegistry,
		private readonly env: ServiceEnvResolver,
		private readonly cipher: ServiceSecretCipher,
		private readonly patches: ServicePatchService
	) {}

	onModuleInit(): void {
		this.gitSources.register(ServiceKind.APPLICATION, (manager, serviceId) =>
			manager.findOne(Application, { service: serviceId })
		);
		this.kinds.registerSource(ServiceKind.APPLICATION, async (service) =>
			this.configuration(
				service,
				await this.entityManager.findOneOrFail(Application, {
					service: service.id,
				}),
				await this.patches.enabledForService(service.organizationId, service.id)
			)
		);
	}

	async configuration(
		service: Service,
		application: Application,
		patches: readonly OpenedServicePatch[]
	): Promise<ServiceConfiguration> {
		return [
			...settingEntries({
				[ServiceConfigurationField.SOURCE_TYPE]: application.sourceType,
				[ServiceConfigurationField.PRE_DEPLOY_COMMAND]:
					service.preDeployCommand,
				[ServiceConfigurationField.POST_DEPLOY_COMMAND]:
					service.postDeployCommand,
			}),
			...(application.sourceType === ApplicationSourceType.DOCKER
				? this.imageEntries(service, application)
				: [
						...sourceCodeEntries(application),
						...patchEntries(patches),
						...(await this.buildEntries(service, application)),
					]),
		];
	}

	private imageEntries(
		service: Service,
		application: Application
	): ServiceConfiguration {
		return settingEntries({
			[ServiceConfigurationField.DOCKER_IMAGE]: application.dockerImage,
			[ServiceConfigurationField.REGISTRY_URL]: application.registryUrl || null,
			[ServiceConfigurationField.REGISTRY_USERNAME]:
				application.registryUsername || null,
			[ServiceConfigurationField.REGISTRY_PASSWORD]:
				this.cipher.open(
					service,
					ServiceSecretField.REGISTRY_PASSWORD,
					application.encryptedRegistryPassword
				) || null,
		});
	}

	private async buildEntries(
		service: Service,
		application: Application
	): Promise<ServiceConfiguration> {
		const buildType = effectiveBuildType(application);
		const settings = settingEntries({
			[ServiceConfigurationField.BUILD_TYPE]: buildType,
			[ServiceConfigurationField.BUILD_PATH]:
				activeBuildPath(application) || null,
			...(buildType === BuildType.DOCKERFILE
				? dockerfileSettings(application)
				: {
						[ServiceConfigurationField.PUBLISH_DIRECTORY]:
							application.publishDirectory || null,
						[ServiceConfigurationField.STATIC_SPA]:
							application.isStaticSpa || null,
					}),
		});
		if (buildType === BuildType.STATIC) return settings;
		const [buildArguments, buildSecrets] = await Promise.all([
			this.env.inspect(
				service,
				this.cipher.open(
					service,
					ServiceSecretField.BUILD_ARGS,
					application.encryptedBuildArgs
				)
			),
			this.env.inspect(
				service,
				this.cipher.open(
					service,
					ServiceSecretField.BUILD_SECRETS,
					application.encryptedBuildSecrets
				)
			),
		]);
		return [
			...settings,
			...keyedEntries(ServiceConfigurationField.BUILD_ARGS, buildArguments),
			...keyedEntries(ServiceConfigurationField.BUILD_SECRETS, buildSecrets),
		];
	}
}

function sourceCodeEntries(application: Application): ServiceConfiguration {
	const { sourceType, dropArchiveHash, dockerfileContent } = application;
	return [
		...gitSourceEntries(application),
		...settingEntries({
			[ServiceConfigurationField.DROP_ARCHIVE]:
				sourceType === ApplicationSourceType.DROP ? dropArchiveHash : null,
			[ServiceConfigurationField.DOCKERFILE_CONTENT]:
				sourceType === ApplicationSourceType.DOCKERFILE
					? dockerfileContent
					: null,
		}),
	];
}

function dockerfileSettings(application: Application) {
	return {
		...(application.sourceType !== ApplicationSourceType.DOCKERFILE && {
			[ServiceConfigurationField.DOCKERFILE_PATH]:
				application.dockerfile || null,
			[ServiceConfigurationField.DOCKER_CONTEXT_PATH]:
				application.dockerContextPath || null,
		}),
		[ServiceConfigurationField.DOCKER_BUILD_STAGE]:
			application.dockerBuildStage || null,
		[ServiceConfigurationField.CREATE_ENV_FILE]:
			application.createEnvFile || null,
	};
}
