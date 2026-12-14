/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { DOCKER_HUB_URL } from '@snapflow/schemas/docker-registry/constants/docker-hub.constants';
import { ImageReference } from '../../common/values/image-reference.value';
import { PLATFORM_REGISTRY_IMAGE_FORBIDDEN } from '../constants/platform-registry-image.constants';
import { DockerRegistry } from '../entities/docker-registry.entity';
import { RegistryType } from '../enums/registry-type.enum';
import { isForeignPlatformRegistryImage } from '../utils/platform-registry-image.util';
import {
	findRegistryByUrlMatch,
	isDockerHubRegistry,
	temporaryRegistryConfig,
} from '../utils/registry-match.util';
import {
	registryBuildCacheNamespace,
	registryPushNamespace,
} from '../utils/registry-token-scope.util';
import { DockerRegistryLookupService } from './docker-registry-lookup.service';
import { SnapshotManagerRegistryService } from './snapshot-manager-registry.service';

@Injectable()
export class DockerRegistrySourceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly lookup: DockerRegistryLookupService,
		private readonly snapshotManager: SnapshotManagerRegistryService
	) {}

	async findSourceRegistryBySnapshotImageName(
		imageName: string,
		organizationId?: string
	): Promise<DockerRegistry | null> {
		const organizationRegistries = organizationId
			? await this.organizationRegistries(organizationId)
			: [];
		return findRegistryByUrlMatch(
			[...organizationRegistries, ...(await this.lookup.internalRegistries())],
			imageName
		);
	}

	async assertSnapshotSourceAllowed(
		imageName: string,
		organizationId: string
	): Promise<void> {
		const registries = await this.entityManager.find(
			DockerRegistry,
			{ registryType: { $ne: RegistryType.ORGANIZATION } },
			{ fields: ['url'] }
		);
		const platformRegistryUrls = [
			this.snapshotManager.registryUrl,
			...registries.map((registry) => registry.url),
		];
		if (
			isForeignPlatformRegistryImage(
				imageName,
				platformRegistryUrls,
				organizationId
			)
		) {
			throw new ForbiddenException({
				code: PLATFORM_REGISTRY_IMAGE_FORBIDDEN,
				message:
					'Snapshots can only use platform registry images pushed to your organization namespace',
			});
		}
	}

	async findRegistryByImageName(
		imageName: string,
		organizationId?: string
	): Promise<DockerRegistry | null> {
		const image = ImageReference.parse(imageName);

		if (!image.isDockerHub) {
			const registry = await this.findSourceRegistryBySnapshotImageName(
				imageName,
				organizationId
			);
			return registry ?? temporaryRegistryConfig(image.domain);
		}

		if (organizationId) {
			const dockerHubRegistry = (
				await this.organizationRegistries(organizationId)
			).find(isDockerHubRegistry);
			if (dockerHubRegistry) {
				return dockerHubRegistry;
			}
		}
		return temporaryRegistryConfig(DOCKER_HUB_URL);
	}

	async getBuildSourceRegistries(
		organizationId: string
	): Promise<DockerRegistry[]> {
		const sourceRegistries =
			await this.organizationSourceRegistries(organizationId);

		const organizationHasDockerHubCreds =
			sourceRegistries.some(isDockerHubRegistry);
		if (!organizationHasDockerHubCreds) {
			const defaultDockerHubRegistry =
				await this.lookup.getDefaultDockerHubRegistry();
			if (defaultDockerHubRegistry) {
				sourceRegistries.push(defaultDockerHubRegistry);
			}
		}

		return sourceRegistries;
	}

	private async organizationSourceRegistries(
		organizationId: string
	): Promise<DockerRegistry[]> {
		return [
			this.organizationPushSourceRegistry(organizationId),
			...(await this.organizationRegistries(organizationId)),
		];
	}

	private async organizationRegistries(
		organizationId: string
	): Promise<DockerRegistry[]> {
		return this.entityManager.find(
			DockerRegistry,
			{ organizationId, registryType: RegistryType.ORGANIZATION },
			{ orderBy: { createdAt: 'DESC' } }
		);
	}

	getBuildCacheRegistry(organizationId: string): DockerRegistry {
		return {
			...this.snapshotManager.transient(),
			project: registryBuildCacheNamespace(organizationId),
		};
	}

	private organizationPushSourceRegistry(
		organizationId: string
	): DockerRegistry {
		return {
			...this.snapshotManager.transient(),
			project: registryPushNamespace(organizationId),
		};
	}
}
