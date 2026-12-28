/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	ContainerHealthCheck,
	WorkloadContainer,
} from '../../../machine/dto/contract/workload-pod.dto';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import { ENDPOINT_HEALTH_CHECK } from '../../constants/container-health.constants';
import { NEW_VERSION_STEADY_SECONDS } from '../../constants/service.constants';
import { withDefaultHealth } from './container-health.util';

export const EndpointProtocol = {
	HTTP: 'http',
	TCP: 'tcp',
} as const;

export type EndpointProtocol =
	(typeof EndpointProtocol)[keyof typeof EndpointProtocol];

export interface ServiceEndpoint {
	container: string | null;
	port: number;
	protocol: EndpointProtocol;
}

function endpointProbe({
	port,
	protocol,
}: ServiceEndpoint): ContainerHealthCheck['probe'] {
	return protocol === EndpointProtocol.HTTP
		? { kind: 'http', port, path: ENDPOINT_HEALTH_CHECK.path }
		: { kind: 'tcp', port };
}

export function endpointHealth(
	endpoint: ServiceEndpoint
): ContainerHealthCheck {
	return {
		probe: endpointProbe(endpoint),
		intervalSeconds: ENDPOINT_HEALTH_CHECK.intervalSeconds,
		timeoutSeconds: ENDPOINT_HEALTH_CHECK.timeoutSeconds,
		retries: ENDPOINT_HEALTH_CHECK.retries,
		startPeriodSeconds: ENDPOINT_HEALTH_CHECK.startPeriodSeconds,
		startIntervalSeconds: ENDPOINT_HEALTH_CHECK.startIntervalSeconds,
	};
}

function containerEndpoint(
	{ name }: WorkloadContainer,
	single: boolean,
	endpoints: readonly ServiceEndpoint[]
): ServiceEndpoint | undefined {
	const own = endpoints.filter(({ container }) =>
		container === null ? single : container === name
	);
	return (
		own.find(({ protocol }) => protocol === EndpointProtocol.HTTP) ?? own[0]
	);
}

function withSteadyRun(container: WorkloadContainer): WorkloadContainer {
	return container.workload?.readiness
		? container
		: {
				...container,
				workload: {
					...container.workload,
					minimumReadySeconds: NEW_VERSION_STEADY_SECONDS,
				},
			};
}

export function withEndpointHealth(
	{ spec, restart }: WorkloadPodSource,
	endpoints: readonly ServiceEndpoint[]
): WorkloadPodSource {
	const single = spec.containers.length === 1;
	const containers = spec.containers.map((container) => {
		if (container.workload?.readiness) return container;
		const endpoint = containerEndpoint(container, single, endpoints);
		return withSteadyRun(
			withDefaultHealth(container, endpoint && endpointHealth(endpoint))
		);
	});
	return { spec: { ...spec, containers }, restart };
}
