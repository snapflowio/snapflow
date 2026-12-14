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
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { DockerRegistry } from '../entities/docker-registry.entity';
import { RegistryType } from '../enums/registry-type.enum';

export const dockerRegistrySchema = contract(
	'DockerRegistry',
	z.object({
		id: z.string().meta({
			description: 'Registry ID',
			example: '123e4567-e89b-12d3-a456-426614174000',
		}),
		name: z
			.string()
			.meta({ description: 'Registry name', example: 'My Docker Hub' }),
		url: z.string().meta({
			description: 'Registry URL',
			example: 'https://registry.hub.docker.com',
		}),
		username: z
			.string()
			.meta({ description: 'Registry username', example: 'username' }),
		project: z
			.string()
			.meta({ description: 'Registry project', example: 'my-project' }),
		registryType: z.enum(RegistryType).meta({
			description: 'Registry type',
			example: RegistryType.INTERNAL,
		}),
		createdAt: z.iso.datetime().meta({
			description: 'Creation timestamp',
			example: TIMESTAMP_EXAMPLE,
		}),
		updatedAt: z.iso.datetime().meta({
			description: 'Last update timestamp',
			example: TIMESTAMP_EXAMPLE,
		}),
	})
);

export type DockerRegistryDto = z.input<typeof dockerRegistrySchema>;

export function toDockerRegistryDto(
	dockerRegistry: DockerRegistry
): DockerRegistryDto {
	return {
		id: dockerRegistry.id,
		name: dockerRegistry.name,
		url: dockerRegistry.url,
		username: dockerRegistry.username,
		project: dockerRegistry.project,
		registryType: dockerRegistry.registryType,
		createdAt: dockerRegistry.createdAt.toISOString(),
		updatedAt: dockerRegistry.updatedAt.toISOString(),
	};
}

export const dockerRegistryPageSchema = cursorPage(
	'DockerRegistryPage',
	dockerRegistrySchema
);

export type DockerRegistryPageDto = z.input<typeof dockerRegistryPageSchema>;
