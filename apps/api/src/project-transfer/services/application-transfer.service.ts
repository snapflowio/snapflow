/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { wrap } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import {
	type ApplicationRecord,
	ApplicationService,
} from '../../application/services/application.service';
import { ApplicationSourceEditor } from '../../application/services/application-source-editor.service';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { Service } from '../../service/entities/service.entity';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import type { ServiceCreationTarget } from '../../service/services/service.service';
import { PROJECT_TRANSFER_WARNING } from '../constants/project-transfer.constants';
import {
	type ApplicationBundle,
	applicationBundleBuildSchema,
	applicationBundleSettingsSchema,
	type ImportedApplication,
	type ImportedService,
} from '../dto/project-bundle.dto';
import { exportedGitSource } from '../utils/exported-git-source.util';
import { portableSettings } from '../utils/exported-settings.util';

@Injectable()
export class ApplicationTransferService {
	constructor(
		private readonly applications: ApplicationService,
		private readonly sources: ApplicationSourceEditor,
		private readonly cipher: ServiceSecretCipher
	) {}

	async export(
		{ organizationId, id }: Service,
		warnings: string[]
	): Promise<ApplicationBundle> {
		const record = await this.applications.findOne(organizationId, id);
		const { service, application } = record;
		const columns = wrap(application).toObject();
		return {
			kind: ServiceKind.APPLICATION,
			settings: applicationBundleSettingsSchema.parse({
				...columns,
				...portableSettings(service, warnings),
			}),
			environment: {
				...this.applications.secrets(record),
				createEnvFile: application.createEnvFile,
			},
			build: applicationBundleBuildSchema.parse(columns),
			source: this.source(record, warnings),
		};
	}

	async import(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		target: ServiceCreationTarget,
		identity: Pick<ImportedService, 'name' | 'description'>,
		{ settings, environment, build, source }: ImportedApplication
	): Promise<Service> {
		const { service } = await this.applications.add(manager, target, identity);
		const owner = [authContext.organizationId, service.id] as const;
		await this.applications.saveEnvironment(...owner, environment);
		await this.sources.saveBuild(...owner, build);
		switch (source?.type) {
			case ApplicationSourceType.DOCKER:
				await this.sources.saveDocker(...owner, source.input);
				break;
			case ApplicationSourceType.DOCKERFILE:
				await this.sources.saveDockerfile(...owner, source.input);
				break;
			case ApplicationSourceType.GIT:
				await this.sources.saveGit(authContext, service.id, source.input);
				break;
		}
		await this.applications.update(...owner, settings);
		return service;
	}

	private source(
		{ service, application }: ApplicationRecord,
		warnings: string[]
	): ApplicationBundle['source'] {
		switch (application.sourceType) {
			case ApplicationSourceType.DOCKER:
				return application.dockerImage
					? {
							type: ApplicationSourceType.DOCKER,
							input: {
								dockerImage: application.dockerImage,
								username: application.registryUsername,
								password: this.cipher.open(
									service,
									ServiceSecretField.REGISTRY_PASSWORD,
									application.encryptedRegistryPassword
								),
								registryUrl: application.registryUrl,
							},
						}
					: null;
			case ApplicationSourceType.DOCKERFILE:
				return application.dockerfileContent
					? {
							type: ApplicationSourceType.DOCKERFILE,
							input: { dockerfileContent: application.dockerfileContent },
						}
					: null;
			case ApplicationSourceType.DROP:
				warnings.push(
					PROJECT_TRANSFER_WARNING.archiveNotIncluded(service.name)
				);
				return null;
			default: {
				const git = exportedGitSource(application, service.name, warnings);
				return (
					git && {
						type: ApplicationSourceType.GIT,
						input: {
							...git,
							buildPath:
								application.customGitBuildPath ??
								APPLICATION_DEFAULTS.BUILD_PATH,
						},
					}
				);
			}
		}
	}
}
