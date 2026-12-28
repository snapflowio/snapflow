/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadContainer } from '../../machine/dto/contract/workload-pod.dto';
import type { RegistryImageConfiguration } from '../../registry/schemas/registry-image.schema';
import type { ImageConfigurationReader } from '../../service/types/service-deployment.types';
import { withDefaultHealth } from '../../service/utils/readiness/container-health.util';
import { ContainerDependencyCondition } from '../../workload/enums/container-dependency-condition.enum';
import { ContainerMountKind } from '../../workload/enums/container-mount-kind.enum';
import type { WorkloadPodSource } from '../../workload/utils/runtime/workload-runtime-spec.util';
import { COMPOSE_PROBLEMS } from '../constants/compose-message.constants';
import type { ComposeConfig } from '../schemas/compose-config.schema';
import { composeImageHealth } from './compose-health.util';
import { ComposeReport } from './compose-report.util';
import { anonymousVolumePath, normalizedTarget } from './compose-storage.util';

export async function withImageDefaults(
	{ spec, restart }: WorkloadPodSource,
	{ services }: ComposeConfig,
	readImage: ImageConfigurationReader
): Promise<WorkloadPodSource> {
	const containers = await Promise.all(
		spec.containers.map(async (container) => {
			const image = await readImage(container.image);
			return withDefaultHealth(
				withImageVolumes(container, image),
				composeImageHealth(image, services[container.name]?.healthcheck)
			);
		})
	);
	assertDependenciesHaveHealth(containers);
	return { spec: { ...spec, containers }, restart };
}

function withImageVolumes(
	container: WorkloadContainer,
	{ Volumes }: RegistryImageConfiguration
): WorkloadContainer {
	const mounts = container.mounts ?? [];
	const mounted = new Set(mounts.map(({ target }) => target));
	const volumes = new Set(Object.keys(Volumes ?? {}).map(normalizedTarget));
	const anonymous = [...volumes]
		.filter((target) => !mounted.has(target))
		.map((target) => ({
			kind: ContainerMountKind.DATA_VOLUME,
			source: anonymousVolumePath(container.name, target),
			target,
		}));
	return anonymous.length > 0
		? { ...container, mounts: [...mounts, ...anonymous] }
		: container;
}

function assertDependenciesHaveHealth(
	containers: readonly WorkloadContainer[]
): void {
	const report = new ComposeReport();
	const checked = new Set(
		containers
			.filter(({ workload }) => workload?.health)
			.map(({ name }) => name)
	);
	for (const { name, dependsOn } of containers) {
		for (const { container, condition } of dependsOn ?? []) {
			if (
				condition === ContainerDependencyCondition.HEALTHY &&
				!checked.has(container)
			) {
				report.problem(COMPOSE_PROBLEMS.dependencyUnhealthy(name, container));
			}
		}
	}
	report.assertValid();
}
