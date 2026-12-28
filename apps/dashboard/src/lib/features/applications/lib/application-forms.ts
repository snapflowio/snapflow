/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerRegistry } from '@snapflow/api-client';
import { imageReferenceField } from '@snapflow/schemas/registry/fields/image-reference.field';
import { registryForImage } from '@snapflow/schemas/registry/utils/registry-match.util';
import * as z from 'zod';
import { RegistryAccess, savedRegistryAddress } from './image-registry.ts';

export const newDockerApplicationFormSchema = z.object({
	dockerImage: imageReferenceField,
	name: z.string().trim().min(1, 'Name is required'),
	appName: z.string(),
	description: z.string(),
	generateDomain: z.boolean(),
});

export function dockerSourceFormSchema(
	registries: readonly ContainerRegistry[]
) {
	return z
		.object({
			access: z.string(),
			dockerImage: imageReferenceField,
			registryUrl: z.string(),
			username: z.string(),
			password: z.string(),
		})
		.superRefine(({ access, dockerImage, username, password }, context) => {
			const registry = registries.find(({ id }) => id === access);
			if (
				registry &&
				registryForImage(registries, dockerImage)?.id !== registry.id
			) {
				context.addIssue({
					code: 'custom',
					path: ['dockerImage'],
					message: `${registry.registryName} only serves images from ${savedRegistryAddress(registry)}`,
				});
			}
			if (access !== RegistryAccess.Custom) return;
			if (!username.trim()) {
				context.addIssue({
					code: 'custom',
					path: ['username'],
					message: 'Username is required',
				});
			}
			if (!password) {
				context.addIssue({
					code: 'custom',
					path: ['password'],
					message: 'Enter the password each time you save the credentials',
				});
			}
		});
}
