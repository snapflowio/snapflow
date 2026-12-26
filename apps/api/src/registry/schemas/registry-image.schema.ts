/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const registryImageIndexSchema = z.object({
	manifests: z
		.array(
			z.object({
				digest: z.string(),
				platform: z
					.object({ os: z.string(), architecture: z.string() })
					.optional(),
			})
		)
		.min(1),
});

export const registryImageManifestSchema = z.object({
	config: z.object({ digest: z.string() }),
});

const storedDescriptorSchema = z.object({ digest: z.string() });

export const registryStoredManifestSchema = z.object({
	config: storedDescriptorSchema.optional(),
	layers: z.array(storedDescriptorSchema).optional(),
	manifests: z.array(storedDescriptorSchema).optional(),
});

const imageHealthCheckSchema = z.object({
	Test: z.array(z.string()).nullish(),
	Interval: z.number().nullish(),
	Timeout: z.number().nullish(),
	Retries: z.number().nullish(),
	StartPeriod: z.number().nullish(),
	StartInterval: z.number().nullish(),
});

export const registryImageContainerSchema = z.object({
	Env: z.array(z.string()).nullish(),
	Volumes: z.record(z.string(), z.unknown()).nullish(),
	Healthcheck: imageHealthCheckSchema.nullish(),
});

export const registryImageConfigurationSchema = z.object({
	config: registryImageContainerSchema.nullish(),
});

export type RegistryImageConfiguration = z.output<
	typeof registryImageContainerSchema
>;
