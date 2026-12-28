/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import type { Registry } from '../../registry/entities/registry.entity';
import type { RegistryImageConfiguration } from '../../registry/schemas/registry-image.schema';
import type { WorkloadPodSource } from '../../workload/utils/runtime/workload-runtime-spec.util';
import type { Service } from '../entities/service.entity';
import type { ServiceConfiguration } from '../schemas/service-configuration.schema';
import type { ServiceRelease } from '../schemas/service-release.schema';

export interface ServiceImageSource {
	image: string;
	registry: Registry | null;
	source: ServiceConfiguration;
	sourceEnv?: Readonly<Record<string, string>>;
}

export interface ServicePodSource {
	pod: WorkloadPodSource;
	env: Readonly<Record<string, string>>;
	registries: Readonly<Record<string, Registry>>;
	configuration: ServiceConfiguration;
}

export type ServiceDeploymentSource = ServiceImageSource | ServicePodSource;

export type ImageConfigurationReader = (
	image: string
) => Promise<RegistryImageConfiguration>;

export interface ServiceDeploymentPlan {
	service: Service;
	rollbackActive: boolean;
	resolveSource(): Promise<ServiceDeploymentSource>;
	withImageDefaults?(
		pod: WorkloadPodSource,
		readImage: ImageConfigurationReader
	): Promise<WorkloadPodSource>;
	dataVersion?(
		image: string,
		registry: Registry | null
	): Promise<string | null>;
	beforeRollout?(
		release: ServiceRelease,
		context: DeploymentStepContext
	): Promise<ServiceRelease>;
	afterRollout?(
		release: ServiceRelease,
		context: DeploymentStepContext
	): Promise<void>;
}
