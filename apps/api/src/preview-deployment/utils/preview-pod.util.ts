/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import type { Application } from '../../application/entities/application.entity';
import { previewProbePort } from '../../application/utils/application-port.util';
import type { ContainerHealthCheck } from '../../machine/dto/contract/workload-pod.dto';
import type { Service } from '../../service/entities/service.entity';
import type { OpenedServiceMount } from '../../service/types/service-mount.types';
import { EMPTY_SERVICE_RUNTIME } from '../../service/types/service-runtime.types';
import { containerHealth } from '../../service/utils/readiness/container-health.util';
import { servicePod } from '../../service/utils/service-pod.util';
import type { WorkloadPodSource } from '../../workload/utils/runtime/workload-runtime-spec.util';

export interface PreviewPodSource {
	service: Service;
	application: Application;
	image: string;
	mounts: readonly OpenedServiceMount[];
	production: Readonly<Record<string, string>>;
}

function previewHealth(
	health: ContainerHealthCheck,
	{ application, production }: PreviewPodSource
): ContainerHealthCheck {
	const { probe } = health;
	if (probe.kind === 'exec') return health;
	return {
		...health,
		probe: {
			...probe,
			port: previewProbePort(application, probe.port, production),
		},
	};
}

export function previewPod(source: PreviewPodSource): WorkloadPodSource {
	const { service, image, mounts } = source;
	const pod = servicePod(
		service,
		image,
		mounts.filter(({ type }) => type === ServiceMountType.FILE),
		EMPTY_SERVICE_RUNTIME
	);
	if (!service.healthCheck) return pod;
	const health = containerHealth(previewHealth(service.healthCheck, source));
	return {
		...pod,
		spec: {
			...pod.spec,
			containers: pod.spec.containers.map((container) => ({
				...container,
				workload: { ...container.workload, ...health },
			})),
		},
	};
}
