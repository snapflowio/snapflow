/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Loaded, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type {
	ContainerHealthCheck,
	WorkloadContainer,
	WorkloadPod,
} from '../../../machine/dto/contract/workload-pod.dto';
import { WorkloadSecretEnvCipher } from '../../../secrets/services/workload-secret-env-cipher.service';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import type { ImageRegistries } from '../../../workload/types/image-registries.types';
import { SERVICE_SOURCE_VARIABLES } from '../../constants/service.constants';
import { ServiceRollout } from '../../entities/service-rollout.entity';
import type { RestorableVersion } from '../../schemas/restorable-version.schema';
import { servingReplicas } from '../../utils/readiness/serving-replicas.util';
import {
	isReady,
	isStarted,
} from '../../utils/readiness/workload-readiness.util';
import {
	type ServiceWorkloadOwner,
	serviceOwner,
} from '../../utils/service-owner.util';

export interface RunningImage {
	image: string;
	health: ContainerHealthCheck | null;
	registries: ImageRegistries;
	sourceEnv: Readonly<Record<string, string>>;
}

export interface CurrentContainer {
	name: string;
	image: string;
	env: Readonly<Record<string, string>>;
}

function containerEnv(
	{ env, secretEnv }: WorkloadContainer,
	secrets: Readonly<Record<string, string>>
): Record<string, string> {
	const opened = secretEnv
		? Object.fromEntries(
				Object.entries(secretEnv).flatMap(([variable, secret]) =>
					Object.hasOwn(secrets, secret) ? [[variable, secrets[secret]]] : []
				)
			)
		: secrets;
	return { ...env, ...opened };
}

@Injectable()
export class ServiceWorkloadService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly envCipher: WorkloadSecretEnvCipher
	) {}

	live(serviceId: string): Promise<Workload[]> {
		return this.liveOf(serviceOwner(serviceId));
	}

	liveOf(owner: ServiceWorkloadOwner): Promise<Workload[]> {
		return this.entityManager.fork().find(
			Workload,
			{
				...owner,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
			},
			{ orderBy: { replicaIndex: QueryOrder.ASC, createdAt: QueryOrder.ASC } }
		);
	}

	async ready(serviceId: string): Promise<Workload | null> {
		return (await this.live(serviceId)).findLast(isReady) ?? null;
	}

	async started(serviceId: string): Promise<Workload | null> {
		const workloads = await this.live(serviceId);
		return workloads.findLast(isStarted) ?? null;
	}

	byIds(workloadIds: readonly string[]): Promise<Workload[]> {
		return this.entityManager
			.fork()
			.find(Workload, { id: { $in: [...workloadIds] } });
	}

	async areLive(
		serviceId: string,
		workloadIds: readonly string[]
	): Promise<boolean> {
		if (workloadIds.length === 0) return false;
		const live = await this.live(serviceId);
		const liveIds = new Set(live.map(({ id }) => id));
		return workloadIds.every((id) => liveIds.has(id));
	}

	async currentPod(serviceId: string): Promise<WorkloadPod | null> {
		const workload = await this.current(serviceId);
		return workload?.runtimeSpec?.pod ?? null;
	}

	async serving(serviceId: string): Promise<readonly Workload[]> {
		const [replicas, rollout] = await Promise.all([
			this.live(serviceId),
			this.entityManager.fork().findOne(ServiceRollout, { serviceId }),
		]);
		return servingReplicas(replicas, rollout);
	}

	private async current(
		serviceId: string
	): Promise<Loaded<Workload, 'runtimeSpec' | 'encryptedSecretEnv'> | null> {
		const [first] = await this.serving(serviceId);
		if (!first) return null;
		return this.entityManager
			.fork()
			.findOne(
				Workload,
				{ id: first.id },
				{ populate: ['runtimeSpec', 'encryptedSecretEnv'] }
			);
	}

	async currentImage(serviceId: string): Promise<RunningImage | null> {
		const workload = await this.current(serviceId);
		const container = workload?.runtimeSpec?.pod?.containers[0];
		if (!container) return null;
		const env = this.envCipher.open(workload, workload.encryptedSecretEnv);
		return {
			image: container.image,
			health: container.workload?.health ?? null,
			registries: workload.runtimeRegistries ?? {},
			sourceEnv: Object.fromEntries(
				SERVICE_SOURCE_VARIABLES.flatMap((name) =>
					Object.hasOwn(env, name) ? [[name, env[name]]] : []
				)
			),
		};
	}

	async currentContainers(serviceId: string): Promise<CurrentContainer[]> {
		const workload = await this.current(serviceId);
		const containers = workload?.runtimeSpec?.pod?.containers;
		if (!containers) return [];
		const secrets = this.envCipher.open(workload, workload.encryptedSecretEnv);
		return containers.map((container) => ({
			name: container.name,
			image: container.image,
			env: containerEnv(container, secrets),
		}));
	}

	async currentContainer(
		serviceId: string,
		name: string
	): Promise<CurrentContainer | null> {
		const containers = await this.currentContainers(serviceId);
		return containers.find((container) => container.name === name) ?? null;
	}

	async restorable(
		previous: readonly Workload[]
	): Promise<RestorableVersion | null> {
		const [first] = previous;
		if (!first?.machineId) return null;
		const workload = await this.entityManager
			.fork()
			.findOneOrFail(
				Workload,
				{ id: first.id },
				{ populate: ['runtimeSpec', 'encryptedSecretEnv'] }
			);
		const { runtimeSpec } = workload;
		if (!runtimeSpec?.pod) return null;
		const [volume] = workload.volumes;
		return {
			replicas: new Set(previous.map(({ replicaIndex }) => replicaIndex)).size,
			started: previous.some(
				({ desiredState }) => desiredState === WorkloadDesiredState.STARTED
			),
			pod: { spec: runtimeSpec.pod, restart: runtimeSpec.restart },
			env: this.envCipher.open(workload, workload.encryptedSecretEnv),
			resources: {
				cpu: workload.cpu,
				cpuClass: workload.cpuClass,
				memoryGiB: workload.mem,
				diskGiB: workload.disk,
				gpu: workload.gpu,
				gpuType: workload.gpuType ?? null,
				interruptible: workload.placementInterruptible,
			},
			registries: workload.runtimeRegistries ?? {},
			machineId: first.machineId,
			allowsContainerIsolation: workload.placementAllowsContainerIsolation,
			dataVolumeId: volume?.volumeId ?? null,
			deploymentId: workload.deploymentId ?? null,
		};
	}
}
