/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { BuildType } from '@snapflow/schemas/application/enums/build-type.enum';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { ImageBuildKind } from '../../machine/enums/image-build-kind.enum';
import type { Application } from '../entities/application.entity';

export const APPLICATION_PORT_VARIABLE = 'PORT';

export const PROVIDER_SOURCE_TYPES = {
	[GitProviderType.GITHUB]: ApplicationSourceType.GITHUB,
	[GitProviderType.GITLAB]: ApplicationSourceType.GITLAB,
	[GitProviderType.GITEA]: ApplicationSourceType.GITEA,
	[GitProviderType.BITBUCKET]: ApplicationSourceType.BITBUCKET,
} as const satisfies Record<GitProviderType, ApplicationSourceType>;

export const BUILD_PATH_COLUMNS = {
	[GitProviderType.GITHUB]: 'buildPath',
	[GitProviderType.GITLAB]: 'gitlabBuildPath',
	[GitProviderType.GITEA]: 'giteaBuildPath',
	[GitProviderType.BITBUCKET]: 'bitbucketBuildPath',
} as const satisfies Record<GitProviderType, keyof Application>;

export const BUILD_KINDS: Readonly<Record<BuildType, ImageBuildKind>> = {
	[BuildType.DOCKERFILE]: ImageBuildKind.DOCKERFILE,
	[BuildType.STATIC]: ImageBuildKind.STATIC,
	[BuildType.NIXPACKS]: ImageBuildKind.NIXPACKS,
	[BuildType.RAILPACK]: ImageBuildKind.RAILPACK,
	[BuildType.HEROKU_BUILDPACKS]: ImageBuildKind.HEROKU,
	[BuildType.PAKETO_BUILDPACKS]: ImageBuildKind.PAKETO,
};

export const ZIP_ARCHIVE_SIGNATURE = [0x50, 0x4b, 0x03, 0x04] as const;
