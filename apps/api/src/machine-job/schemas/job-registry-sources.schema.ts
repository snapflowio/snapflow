/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { z } from 'zod';

const registryId = z.string().min(1).nullable();

export const jobRegistrySourcesSchema = z
	.object({
		registry: registryId.optional(),
		sourceRegistry: registryId.optional(),
		destinationRegistry: registryId.optional(),
		mirrorRegistry: registryId.optional(),
		sourceRegistries: z.array(registryId).optional(),
	})
	.strict();

export type JobRegistrySources = z.infer<typeof jobRegistrySourcesSchema>;
