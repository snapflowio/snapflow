/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DOCKER_HUB_URL } from '@snapflow/schemas/registry/constants/docker-hub.constants';
import { Registry } from '../entities/registry.entity';
import { RegistryType } from '../enums/registry-type.enum';
import { findRegistryByUrlMatch } from '../utils/registry-match.util';
import { SnapshotManagerRegistryService } from './snapshot-manager-registry.service';

@Injectable()
export class RegistryLookupService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotManager: SnapshotManagerRegistryService
	) {}

	async getDefaultDockerHubRegistry(): Promise<Registry | null> {
		return this.entityManager.findOne(Registry, {
			organizationId: null,
			registryType: RegistryType.INTERNAL,
			registryUrl: DOCKER_HUB_URL,
			imagePrefix: null,
		});
	}

	async findInternalRegistryBySnapshotRef(
		ref: string
	): Promise<Registry | null> {
		return findRegistryByUrlMatch(await this.internalRegistries(), ref);
	}

	findPlatformOwnedRegistryBySnapshotRef(ref: string): Registry | null {
		return findRegistryByUrlMatch([this.snapshotManager.internal()], ref);
	}

	async internalRegistries(): Promise<Registry[]> {
		return [
			this.snapshotManager.internal(),
			...(await this.platformInternalRegistries()),
		];
	}

	platformInternalRegistries(): Promise<Registry[]> {
		return this.entityManager.find(Registry, {
			organizationId: null,
			registryType: RegistryType.INTERNAL,
		});
	}
}
