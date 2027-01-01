/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Environment } from '../../../environment/entities/environment.entity';
import { ServiceEvents } from '../../constants/service-events.constants';
import { Service } from '../../entities/service.entity';
import { ServiceDuplicatedEvent } from '../../events/service-duplicated.event';
import {
	buildAppName,
	stripAppNameSuffix,
} from '../../utils/naming/app-name.util';
import {
	type TextRenaming,
	textRenaming,
} from '../../utils/naming/app-name-renaming.util';
import { freeCopyName } from '../../utils/naming/copy-name.util';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../configuration/service-secret-cipher.service';
import { ServiceDataVolumeService } from '../data/service-data-volume.service';
import { ServiceService } from '../service.service';
import { ServiceKindRegistry } from '../service-kind.registry';
import { ServiceResourceDuplicator } from './service-resource-duplicator.service';

interface DuplicationTarget {
	environment: Environment;
	createdBy: string;
	appNames: ReadonlyMap<string, string>;
}

@Injectable()
export class ServiceDuplicationService {
	constructor(
		private readonly services: ServiceService,
		private readonly kinds: ServiceKindRegistry,
		private readonly resources: ServiceResourceDuplicator,
		private readonly cipher: ServiceSecretCipher,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly eventEmitter: EventEmitter2
	) {}

	async duplicate(
		manager: EntityManager,
		sources: readonly Service[],
		target: DuplicationTarget
	): Promise<void> {
		for (const source of sources) {
			await this.copy(manager, source, target);
		}
	}

	private async copy(
		manager: EntityManager,
		source: Service,
		{ environment, createdBy, appNames }: DuplicationTarget
	): Promise<void> {
		const copy = await this.services.create(manager, {
			environment,
			kind: source.kind,
			name: await this.copyName(manager, environment.id, source.name),
			appName:
				appNames.get(source.appName) ??
				buildAppName(stripAppNameSuffix(source.appName)),
			description: source.description,
			createdBy,
		});
		const rename = textRenaming(appNames);
		const reseal = (field: ServiceSecretField, envelope: string | null) =>
			this.cipher.reseal(field, source, copy, envelope);
		const resealText = (field: ServiceSecretField, envelope: string | null) =>
			this.cipher.seal(
				copy,
				field,
				rename(this.cipher.open(source, field, envelope))
			);
		copyServiceConfiguration(source, copy, rename);
		copy.encryptedEnv = resealText(ServiceSecretField.ENV, source.encryptedEnv);
		await this.kinds.duplicate({
			manager,
			source,
			copy,
			rename,
			reseal,
			resealText,
		});
		await this.resources.duplicate(manager, source, copy, rename);
		await this.dataVolumes.replaceEmpty(manager, copy, {
			sizeGiB: await this.dataVolumes.sizeGiB(manager, source),
		});
		await this.eventEmitter.emitAsync(
			ServiceEvents.DUPLICATED,
			new ServiceDuplicatedEvent(manager, source, copy)
		);
		await manager.flush();
	}

	private async copyName(
		manager: EntityManager,
		environmentId: string,
		name: string
	): Promise<string> {
		const services = await manager.find(
			Service,
			{ environmentId },
			{ fields: ['name'] }
		);
		const taken = new Set(services.map((service) => service.name));
		return taken.has(name) ? freeCopyName(name, taken) : name;
	}
}

function copyServiceConfiguration(
	source: Service,
	copy: Service,
	rename: TextRenaming
): void {
	copy.icon = source.icon;
	copy.deployTargetOverride = source.deployTargetOverride;
	copy.machineId = source.machineId;
	copy.acceptsContainerIsolation = source.acceptsContainerIsolation;
	copy.placementOverride = source.placementOverride;
	copy.cpu = source.cpu;
	copy.cpuClass = source.cpuClass;
	copy.memoryGiB = source.memoryGiB;
	copy.diskGiB = source.diskGiB;
	copy.gpu = source.gpu;
	copy.gpuType = source.gpuType;
	copy.interruptible = source.interruptible;
	copy.replicas = source.replicas;
	copy.command = rename(source.command);
	copy.preDeployCommand = rename(source.preDeployCommand);
	copy.postDeployCommand = rename(source.postDeployCommand);
	copy.args = rename(source.args);
	copy.healthCheck = rename(source.healthCheck);
	copy.restartPolicy = source.restartPolicy;
	copy.stopGracePeriodSeconds = source.stopGracePeriodSeconds;
	copy.shmSizeBytes = source.shmSizeBytes;
	copy.ulimits = source.ulimits;
	copy.detachFromEnvironmentNetwork = source.detachFromEnvironmentNetwork;
	copy.autoDeploy = source.autoDeploy;
}
