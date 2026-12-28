/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerHealthCheck } from '../../machine/dto/contract/workload-pod.dto';
import type { RegistryImageConfiguration } from '../../registry/schemas/registry-image.schema';
import {
	commandHealth,
	type HealthTiming,
	imageHealth,
} from '../../service/utils/readiness/container-health.util';
import type { ComposeServiceConfig } from '../schemas/compose-config.schema';
import { durationSeconds } from './compose-duration.util';

type DeclaredHealthCheck = ComposeServiceConfig['healthcheck'];

export function composeHealth({
	healthcheck,
}: ComposeServiceConfig): ContainerHealthCheck | undefined {
	if (!healthcheck || healthcheck.disable) return undefined;
	return commandHealth(healthcheck.test, healthTiming(healthcheck));
}

export function composeImageHealth(
	{ Healthcheck }: RegistryImageConfiguration,
	healthcheck: DeclaredHealthCheck
): ContainerHealthCheck | undefined {
	if (!Healthcheck || healthcheck?.disable || healthcheck?.test?.length) {
		return undefined;
	}
	return imageHealth(Healthcheck, healthTiming(healthcheck));
}

function healthTiming(healthcheck: DeclaredHealthCheck): HealthTiming {
	return {
		interval: durationSeconds(healthcheck?.interval),
		timeout: durationSeconds(healthcheck?.timeout),
		retries: healthcheck?.retries,
		startPeriod: durationSeconds(healthcheck?.start_period),
		startInterval: durationSeconds(healthcheck?.start_interval),
	};
}
