/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import type { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	changeSource,
	disconnectGit,
	GitSourceEditor,
} from '../../git-source/services/git-source-editor.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import {
	BUILD_PATH_COLUMNS,
	PROVIDER_SOURCE_TYPES,
} from '../constants/application-source.constants';
import type {
	SaveApplicationBuildDto,
	SaveDockerfileSourceDto,
	SaveDockerSourceDto,
	SaveDropSourceDto,
	SaveGitProviderSourceDto,
	SaveGitSourceDto,
} from '../dto/application-source.dto';
import { APPLICATION_SOURCE_ERRORS } from '../exceptions/application-source.exception';
import {
	type ApplicationRecord,
	ApplicationService,
} from './application.service';
import { ApplicationDropService } from './application-drop.service';

const GIT_SOURCE_TYPES: ReadonlySet<ApplicationSourceType> = new Set([
	ApplicationSourceType.GIT,
	...Object.values(PROVIDER_SOURCE_TYPES),
]);

@Injectable()
export class ApplicationSourceEditor {
	constructor(
		private readonly applications: ApplicationService,
		private readonly drops: ApplicationDropService,
		private readonly gitSources: GitSourceEditor,
		private readonly cipher: ServiceSecretCipher
	) {}

	saveDocker(
		organizationId: string,
		applicationId: string,
		input: SaveDockerSourceDto
	): Promise<ApplicationRecord> {
		return this.change(
			organizationId,
			applicationId,
			({ service, application }) => {
				application.sourceType = ApplicationSourceType.DOCKER;
				application.dockerImage = input.dockerImage;
				application.registryUsername = input.username ?? null;
				application.registryUrl = input.registryUrl ?? null;
				application.encryptedRegistryPassword = this.cipher.seal(
					service,
					ServiceSecretField.REGISTRY_PASSWORD,
					input.password ?? ''
				);
			}
		);
	}

	async saveGitProvider(
		authContext: OrganizationAuthContext,
		applicationId: string,
		type: GitProviderType,
		input: SaveGitProviderSourceDto
	): Promise<ApplicationRecord> {
		const apply = await this.gitSources.provider(authContext, type, input);
		return this.change(
			authContext.organizationId,
			applicationId,
			({ application }) => {
				application.sourceType = PROVIDER_SOURCE_TYPES[type];
				application[BUILD_PATH_COLUMNS[type]] = input.buildPath;
				apply(application);
			}
		);
	}

	async saveGit(
		authContext: OrganizationAuthContext,
		applicationId: string,
		input: SaveGitSourceDto
	): Promise<ApplicationRecord> {
		const apply = await this.gitSources.remote(authContext, input);
		return this.change(
			authContext.organizationId,
			applicationId,
			({ application }) => {
				application.sourceType = ApplicationSourceType.GIT;
				application.customGitBuildPath = input.buildPath;
				apply(application);
			}
		);
	}

	saveDockerfile(
		organizationId: string,
		applicationId: string,
		{ dockerfileContent, expectedDockerfileContent }: SaveDockerfileSourceDto
	): Promise<ApplicationRecord> {
		return this.change(organizationId, applicationId, ({ application }) => {
			if (
				expectedDockerfileContent !== undefined &&
				expectedDockerfileContent !== (application.dockerfileContent ?? '')
			) {
				throw APPLICATION_SOURCE_ERRORS.dockerfileChanged();
			}
			application.sourceType = ApplicationSourceType.DOCKERFILE;
			application.dockerfileContent = dockerfileContent;
		});
	}

	async saveDrop(
		organizationId: string,
		applicationId: string,
		{ hash, buildPath }: SaveDropSourceDto
	): Promise<ApplicationRecord> {
		await this.drops.assertUploaded(organizationId, hash);
		return this.change(organizationId, applicationId, ({ application }) => {
			application.sourceType = ApplicationSourceType.DROP;
			application.dropArchiveHash = hash;
			application.dropBuildPath = buildPath;
		});
	}

	disconnectGit(
		organizationId: string,
		applicationId: string
	): Promise<ApplicationRecord> {
		return this.change(organizationId, applicationId, ({ application }) => {
			disconnectGit(application);
			for (const column of Object.values(BUILD_PATH_COLUMNS)) {
				application[column] = APPLICATION_DEFAULTS.BUILD_PATH;
			}
			application.customGitBuildPath = null;
			if (GIT_SOURCE_TYPES.has(application.sourceType)) {
				application.sourceType = ApplicationSourceType.GITHUB;
			}
		});
	}

	async saveBuild(
		organizationId: string,
		applicationId: string,
		input: SaveApplicationBuildDto
	): Promise<ApplicationRecord> {
		return this.applications.mutate(
			organizationId,
			applicationId,
			({ application }) => {
				Object.assign(application, input);
			}
		);
	}

	private change(
		organizationId: string,
		applicationId: string,
		apply: (record: ApplicationRecord) => void
	): Promise<ApplicationRecord> {
		return this.applications.mutate(organizationId, applicationId, (record) =>
			changeSource(record.application, () => apply(record))
		);
	}
}
