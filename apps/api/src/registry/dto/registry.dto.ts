/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { ecrRoleOf } from '@snapflow/schemas/registry/utils/ecr-role.util';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { REGISTRY_PASSWORD_REQUIRED_MESSAGE } from '../constants/registry-persistence.constants';
import type { Registry } from '../entities/registry.entity';
import { RegistryType } from '../enums/registry-type.enum';
import {
	registryHost,
	registryImagePrefix,
	registryName,
	registryPassword,
	registryUsername,
} from './fields/registry.field';

const PASSWORD_PATH = ['password'];

const cloudRegistryType = z.literal(RegistryType.CLOUD).meta({
	description: 'Registry type; only cloud registries can be added',
});

const registryLoginFields = z.strictObject({
	registryUrl: registryHost,
	username: registryUsername,
	password: registryPassword,
	registryType: cloudRegistryType,
	imagePrefix: registryImagePrefix,
});

type RegistryLogin = z.output<typeof registryLoginFields>;

function requirePassword(login: RegistryLogin, context: z.RefinementCtx): void {
	if (login.password !== '' || ecrRoleOf(login)) return;
	context.addIssue({
		code: 'custom',
		path: PASSWORD_PATH,
		message: REGISTRY_PASSWORD_REQUIRED_MESSAGE,
	});
}

export const containerRegistrySchema = contract(
	'ContainerRegistry',
	z.object({
		id: z.uuid().meta({ description: 'Registry ID' }),
		registryName: z.string().meta({ description: 'Registry name' }),
		registryUrl: z.string().meta({
			description: 'Registry host, or URL for platform registries',
			example: 'ghcr.io',
		}),
		username: z.string().meta({ description: 'Registry username' }),
		imagePrefix: z
			.string()
			.nullable()
			.meta({ description: 'Namespace images are pulled from and pushed to' }),
		registryType: z.enum(RegistryType).meta({ description: 'Registry type' }),
		createdAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
		updatedAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
	})
);

export type ContainerRegistryDto = z.input<typeof containerRegistrySchema>;

export function toContainerRegistryDto(
	registry: Registry
): ContainerRegistryDto {
	return {
		id: registry.id,
		registryName: registry.registryName,
		registryUrl: registry.registryUrl,
		username: registry.username,
		imagePrefix: registry.imagePrefix,
		registryType: registry.registryType,
		createdAt: registry.createdAt.toISOString(),
		updatedAt: registry.updatedAt.toISOString(),
	};
}

export const createRegistrySchema = contract(
	'CreateRegistry',
	registryLoginFields.extend({ registryName }).superRefine(requirePassword)
);

export type CreateRegistryDto = z.output<typeof createRegistrySchema>;

export const testRegistrySchema = contract(
	'TestRegistry',
	registryLoginFields
		.extend({ registryName: registryName.optional() })
		.superRefine(requirePassword)
);

export type TestRegistryDto = z.output<typeof testRegistrySchema>;

export const updateRegistrySchema = contract(
	'UpdateRegistry',
	registryLoginFields
		.extend({
			registryName,
			password: registryPassword.meta({
				description: 'New password; omit to keep the stored one',
			}),
		})
		.partial()
);

export type UpdateRegistryDto = z.output<typeof updateRegistrySchema>;
