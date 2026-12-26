/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { Service } from '../entities/service.entity';
import type { ServiceConfiguration } from '../schemas/service-configuration.schema';
import type {
	ServiceDuplication,
	ServiceKindDuplicator,
} from '../types/service-duplication.types';
import {
	EMPTY_SERVICE_RUNTIME,
	type ServiceRuntime,
} from '../types/service-runtime.types';
import type { ServiceKindVolumes } from '../types/service-volume.types';

export type ServiceSourceReader = (
	service: Service
) => Promise<ServiceConfiguration>;

export type ServiceRuntimeReader = (
	service: Service
) => Promise<ServiceRuntime>;

@Injectable()
export class ServiceKindRegistry {
	private readonly duplicators = new Map<ServiceKind, ServiceKindDuplicator>();
	private readonly sources = new Map<ServiceKind, ServiceSourceReader>();
	private readonly runtimes = new Map<ServiceKind, ServiceRuntimeReader>();
	private readonly volumes = new Map<ServiceKind, ServiceKindVolumes>();

	registerDuplicator(kind: ServiceKind, duplicator: ServiceKindDuplicator) {
		this.duplicators.set(kind, duplicator);
	}

	duplicate(duplication: ServiceDuplication): Promise<void> {
		const duplicator = this.duplicators.get(duplication.source.kind);
		return duplicator ? duplicator(duplication) : Promise.resolve();
	}

	registerSource(kind: ServiceKind, reader: ServiceSourceReader) {
		this.sources.set(kind, reader);
	}

	source(service: Service): Promise<ServiceConfiguration> {
		const reader = this.sources.get(service.kind);
		return reader ? reader(service) : Promise.resolve([]);
	}

	registerRuntime(kind: ServiceKind, reader: ServiceRuntimeReader) {
		this.runtimes.set(kind, reader);
	}

	runtime(service: Service): Promise<ServiceRuntime> {
		const reader = this.runtimes.get(service.kind);
		return reader ? reader(service) : Promise.resolve(EMPTY_SERVICE_RUNTIME);
	}

	registerVolumes(kind: ServiceKind, volumes: ServiceKindVolumes) {
		this.volumes.set(kind, volumes);
	}

	kindVolumes(kind: ServiceKind): ServiceKindVolumes | undefined {
		return this.volumes.get(kind);
	}
}
