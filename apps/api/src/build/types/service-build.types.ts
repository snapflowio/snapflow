/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitCheckout } from '../../git-provider/types/git-checkout.types';
import type {
	BuildGitSource,
	BuildSourcePatch,
	ImageBuildDefinition,
} from '../../machine/dto/contract/image-build.dto';
import type { Registry } from '../../registry/entities/registry.entity';
import type { Service } from '../../service/entities/service.entity';
import type { PlacementRequestDto } from '../../workload/dto/placement.dto';

export enum ServiceBuildSourceKind {
	GIT = 'git',
	ARCHIVE = 'archive',
	DOCKERFILE = 'dockerfile',
}

export interface ServiceBuildGitSource
	extends Pick<BuildGitSource, 'submodules' | 'lfs'> {
	kind: ServiceBuildSourceKind.GIT;
	checkout: GitCheckout;
}

interface ServiceBuildArchiveSource {
	kind: ServiceBuildSourceKind.ARCHIVE;
	hash: string;
}

interface ServiceBuildDockerfileSource {
	kind: ServiceBuildSourceKind.DOCKERFILE;
}

export type ServiceBuildSource =
	| ServiceBuildGitSource
	| ServiceBuildArchiveSource
	| ServiceBuildDockerfileSource;

export interface ServiceBuildRequest {
	service: Pick<Service, 'id' | 'organizationId'>;
	previewDeploymentId: string | null;
	cacheScope: string;
	source: ServiceBuildSource;
	patches: BuildSourcePatch[];
	definition: Omit<ImageBuildDefinition, 'secretsDigest' | 'cacheScope'>;
	placement: PlacementRequestDto;
}

export interface BuiltImage {
	image: string;
	registry: Registry;
	revision: string | null;
}
