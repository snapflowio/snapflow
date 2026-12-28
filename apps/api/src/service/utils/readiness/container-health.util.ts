/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WORKLOAD_LIMITS } from '@snapflow/schemas/workload/constants/workload.constants';
import type {
	ContainerHealthCheck,
	ContainerWorkload,
	WorkloadContainer,
} from '../../../machine/dto/contract/workload-pod.dto';
import type { RegistryImageConfiguration } from '../../../registry/schemas/registry-image.schema';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import {
	CONTAINER_HEALTH_DEFAULTS,
	CONTAINER_HEALTH_SHELL,
	NANOSECONDS_PER_SECOND,
} from '../../constants/container-health.constants';
import { DEPLOYMENT_READINESS_TIMEOUT_SECONDS } from '../../constants/service.constants';
import type { ImageConfigurationReader } from '../../types/service-deployment.types';

const HEALTH_TEST = {
	COMMAND: 'CMD',
	SHELL: 'CMD-SHELL',
} as const;

export interface HealthTiming {
	interval?: number | null;
	timeout?: number | null;
	retries?: number | null;
	startPeriod?: number | null;
	startInterval?: number | null;
}

type HealthTest = readonly string[] | null | undefined;

type ImageHealthCheck = NonNullable<RegistryImageConfiguration['Healthcheck']>;

export function containerHealth(
	health: ContainerHealthCheck
): Required<Pick<ContainerWorkload, 'health' | 'readiness'>> {
	return {
		health,
		readiness: {
			probe: health.probe,
			startGraceSeconds:
				health.startPeriodSeconds ?? DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
			intervalSeconds: health.startIntervalSeconds ?? health.intervalSeconds,
		},
	};
}

export function commandHealth(
	test: HealthTest,
	{ interval, timeout, retries, startPeriod, startInterval }: HealthTiming
): ContainerHealthCheck | undefined {
	const command = testCommand(test ?? []);
	if (!command) return undefined;
	return {
		probe: { kind: 'exec', command },
		intervalSeconds: probeSeconds(
			interval || CONTAINER_HEALTH_DEFAULTS.intervalSeconds
		),
		timeoutSeconds: probeSeconds(
			timeout || CONTAINER_HEALTH_DEFAULTS.timeoutSeconds
		),
		retries: Math.min(
			retries || CONTAINER_HEALTH_DEFAULTS.retries,
			WORKLOAD_LIMITS.probeFailures
		),
		startPeriodSeconds: startPeriod
			? Math.min(startPeriod, WORKLOAD_LIMITS.startGraceSeconds)
			: undefined,
		startIntervalSeconds: startInterval
			? probeSeconds(startInterval)
			: undefined,
	};
}

export function imageHealth(
	image: ImageHealthCheck,
	declared: HealthTiming = {}
): ContainerHealthCheck | undefined {
	return commandHealth(image.Test, {
		interval: declared.interval || nanosecondsToSeconds(image.Interval),
		timeout: declared.timeout || nanosecondsToSeconds(image.Timeout),
		retries: declared.retries || image.Retries,
		startPeriod:
			declared.startPeriod || nanosecondsToSeconds(image.StartPeriod),
		startInterval:
			declared.startInterval || nanosecondsToSeconds(image.StartInterval),
	});
}

export function withDefaultHealth(
	container: WorkloadContainer,
	health: ContainerHealthCheck | null | undefined
): WorkloadContainer {
	return container.workload?.health || !health
		? container
		: {
				...container,
				workload: { ...container.workload, ...containerHealth(health) },
			};
}

export async function withImageHealth(
	{ spec, restart }: WorkloadPodSource,
	readImage: ImageConfigurationReader
): Promise<WorkloadPodSource> {
	const containers = await Promise.all(
		spec.containers.map(async (container) => {
			if (container.workload?.health) return container;
			const { Healthcheck } = await readImage(container.image);
			return withDefaultHealth(
				container,
				Healthcheck && imageHealth(Healthcheck)
			);
		})
	);
	return { spec: { ...spec, containers }, restart };
}

function testCommand([kind, ...words]: readonly string[]): string[] | null {
	switch (kind) {
		case HEALTH_TEST.COMMAND:
			return words.length > 0 ? words : null;
		case HEALTH_TEST.SHELL:
			return [...CONTAINER_HEALTH_SHELL, words.join(' ')];
		default:
			return null;
	}
}

function probeSeconds(seconds: number): number {
	return Math.min(seconds, WORKLOAD_LIMITS.probeIntervalSeconds);
}

function nanosecondsToSeconds(
	nanoseconds: number | null | undefined
): number | undefined {
	return nanoseconds
		? Math.ceil(nanoseconds / NANOSECONDS_PER_SECOND)
		: undefined;
}
