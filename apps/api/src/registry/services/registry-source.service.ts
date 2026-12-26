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
import { registryForImage } from '@snapflow/schemas/registry/utils/registry-match.util';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import { PLATFORM_REGISTRY_IMAGE_FORBIDDEN } from '../constants/platform-registry-image.constants';
import { Registry } from '../entities/registry.entity';
import { RegistryType } from '../enums/registry-type.enum';
import { isForeignPlatformRegistryImage } from '../utils/platform-registry-image.util';
import {
	findRegistryByUrlMatch,
	temporaryRegistryConfig,
} from '../utils/registry-match.util';
import {
	dockerHubMirrorReference,
	registryPushNamespace,
} from '../utils/registry-token-scope.util';
import { RegistryLookupService } from './registry-lookup.service';
import { SnapshotManagerRegistryService } from './snapshot-manager-registry.service';

export interface SnapshotSource {
	reference: string;
	registry: Registry;
}

@Injectable()
export class RegistrySourceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly lookup: RegistryLookupService,
		private readonly snapshotManager: SnapshotManagerRegistryService
	) {}

	async snapshotSource(
		imageName: string,
		organizationId: string | null | undefined
	): Promise<SnapshotSource> {
		const image = ImageReference.parse(imageName);
		const reference = image.toString();
		const own = organizationId
			? await this.findOrganizationRegistryByImageName(
					imageName,
					organizationId
				)
			: null;
		if (own) return { reference, registry: own };
		if (image.isDockerHub) {
			return {
				reference: dockerHubMirrorReference(
					this.snapshotManager.registryUrl,
					image
				),
				registry: this.snapshotManager.transient(),
			};
		}
		return {
			reference,
			registry:
				findRegistryByUrlMatch(
					await this.lookup.internalRegistries(),
					reference
				) ?? temporaryRegistryConfig(image.domain),
		};
	}

	async assertSnapshotSourceAllowed(
		imageName: string,
		organizationId: string
	): Promise<void> {
		const registries = await this.entityManager.find(
			Registry,
			{ registryType: { $ne: RegistryType.CLOUD } },
			{ fields: ['registryUrl'] }
		);
		const platformRegistryUrls = [
			this.snapshotManager.registryUrl,
			...registries.map((registry) => registry.registryUrl),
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

	async findOrganizationRegistryByImageName(
		imageName: string,
		organizationId: string
	): Promise<Registry | null> {
		const image = ImageReference.parse(imageName);
		const registries = await this.organizationRegistries(organizationId);
		return registryForImage(registries, image.toString());
	}

	async getBuildSourceRegistries(organizationId: string): Promise<Registry[]> {
		return [
			this.organizationPushSourceRegistry(organizationId),
			...(await this.organizationRegistries(organizationId)),
		];
	}

	private async organizationRegistries(
		organizationId: string
	): Promise<Registry[]> {
		return this.entityManager.find(
			Registry,
			{ organizationId, registryType: RegistryType.CLOUD },
			{ orderBy: { createdAt: 'DESC' } }
		);
	}

	private organizationPushSourceRegistry(organizationId: string): Registry {
		return {
			...this.snapshotManager.transient(),
			imagePrefix: registryPushNamespace(organizationId),
		};
	}
}
