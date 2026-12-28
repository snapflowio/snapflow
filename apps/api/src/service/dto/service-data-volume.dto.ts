/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { grownVolumeSize } from '../../volume/dto/fields/volume-size.field';
import { toVolumeDto, volumeSchema } from '../../volume/dto/volume.dto';
import type { Volume } from '../../volume/entities/volume.entity';

export const growServiceDataVolumeSchema = contract(
	'GrowServiceDataVolume',
	z.strictObject({
		sizeGiB: grownVolumeSize.meta({
			description: 'New size of the data volume in GiB; volumes cannot shrink',
		}),
	})
);

export type GrowServiceDataVolumeDto = z.output<
	typeof growServiceDataVolumeSchema
>;

export const serviceDataVolumeGrowthSchema = contract(
	'ServiceDataVolumeGrowth',
	z.object({
		deployment: deploymentSchema.nullable().meta({
			description:
				'Deployment that stops the service, grows the volume and starts the deployed version again; null when no restart is needed',
		}),
	})
);

export type ServiceDataVolumeGrowthDto = z.input<
	typeof serviceDataVolumeGrowthSchema
>;

export function toServiceDataVolumeGrowthDto(
	deployment: Deployment | null
): ServiceDataVolumeGrowthDto {
	return { deployment: deployment && toDeploymentDto(deployment) };
}

export const serviceDataVolumeSchema = contract(
	'ServiceDataVolume',
	z.object({
		volume: volumeSchema.nullable().meta({
			description:
				'Volume that holds the data of the service; null until a deployment or a size request creates it',
		}),
	})
);

export type ServiceDataVolumeDto = z.input<typeof serviceDataVolumeSchema>;

export function toServiceDataVolumeDto(
	volume: Volume | null
): ServiceDataVolumeDto {
	return { volume: volume && toVolumeDto(volume) };
}
