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
import { registryServesImage } from '@snapflow/schemas/registry/utils/registry-match.util';
import { normalizeRegistryUrl } from '@snapflow/schemas/registry/utils/registry-url.util';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import { Registry } from '../../registry/entities/registry.entity';
import { RegistryType } from '../../registry/enums/registry-type.enum';
import { MachineRegistryCredentialService } from '../../registry/services/access/machine-registry-credential.service';
import { RegistrySourceService } from '../../registry/services/registry-source.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { Application } from '../entities/application.entity';

const DOCKER_SOURCE_REGISTRY_NAME = 'the docker source credentials';

@Injectable()
export class ApplicationRegistryService implements OnModuleInit {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: ServiceSecretCipher,
		private readonly registrySources: RegistrySourceService,
		private readonly machineCredentials: MachineRegistryCredentialService
	) {}

	onModuleInit(): void {
		this.machineCredentials.addResolver((registryId) =>
			this.findDockerSourceRegistry(registryId)
		);
	}

	async findForImage(
		application: Application,
		imageName: string
	): Promise<Registry | null> {
		const registry = this.dockerSourceRegistry(application);
		if (
			registry &&
			registryServesImage(
				registry.registryUrl,
				ImageReference.parse(imageName).toString()
			)
		) {
			return registry;
		}
		return this.registrySources.findOrganizationRegistryByImageName(
			imageName,
			application.service.organizationId
		);
	}

	private async findDockerSourceRegistry(
		serviceId: string
	): Promise<Registry | null> {
		const application = await this.entityManager.findOne(
			Application,
			{ service: serviceId },
			{ populate: ['service'] }
		);
		return application && this.dockerSourceRegistry(application);
	}

	private dockerSourceRegistry({
		service,
		dockerImage,
		registryUrl,
		registryUsername,
		encryptedRegistryPassword,
	}: Application): Registry | null {
		if (!dockerImage || !registryUsername || !encryptedRegistryPassword) {
			return null;
		}
		const registry = new Registry();
		registry.id = service.id;
		registry.registryName = DOCKER_SOURCE_REGISTRY_NAME;
		registry.registryUrl = normalizeRegistryUrl(
			registryUrl?.trim() || ImageReference.parse(dockerImage).domain
		);
		registry.username = registryUsername;
		registry.password = this.cipher.open(
			service,
			ServiceSecretField.REGISTRY_PASSWORD,
			encryptedRegistryPassword
		);
		registry.organizationId = service.organizationId;
		registry.registryType = RegistryType.CLOUD;
		return registry;
	}
}
