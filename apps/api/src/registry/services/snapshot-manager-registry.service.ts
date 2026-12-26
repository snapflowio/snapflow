/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { registryEndpoint } from '@snapflow/schemas/registry/utils/registry-url.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	SNAPSHOT_MANAGER_REGISTRIES,
	SNAPSHOT_MANAGER_REGISTRY_TYPES,
	type SnapshotManagerRegistryType,
} from '../constants/snapshot-manager-registry.constants';
import { Registry } from '../entities/registry.entity';
import { RegistryType } from '../enums/registry-type.enum';

@Injectable()
export class SnapshotManagerRegistryService {
	private readonly url: string;

	constructor(config: TypedConfigService) {
		this.url = registryEndpoint(config.getOrThrow('snapshotManager').url);
	}

	internal(): Registry {
		return this.registry(RegistryType.INTERNAL);
	}

	backup(): Registry {
		return this.registry(RegistryType.BACKUP);
	}

	transient(): Registry {
		return this.registry(RegistryType.TRANSIENT);
	}

	manages(registry: Pick<Registry, 'id'>): boolean {
		return this.findById(registry.id) !== null;
	}

	findById(registryId: string): Registry | null {
		const registryType = SNAPSHOT_MANAGER_REGISTRY_TYPES.find(
			(type) => SNAPSHOT_MANAGER_REGISTRIES[type].id === registryId
		);
		return registryType ? this.registry(registryType) : null;
	}

	get registryUrl(): string {
		return this.url;
	}

	private registry(registryType: SnapshotManagerRegistryType): Registry {
		const { id, name } = SNAPSHOT_MANAGER_REGISTRIES[registryType];
		const registry = new Registry();
		registry.id = id;
		registry.registryName = name;
		registry.registryUrl = this.url;
		registry.username = '';
		registry.password = '';
		registry.organizationId = null;
		registry.registryType = registryType;
		return registry;
	}
}
