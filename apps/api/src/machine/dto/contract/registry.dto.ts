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
import { nonBlankString } from '../fields/machine-contract.field';

export const registrySchema = contract(
	'Registry',
	z.object({
		url: nonBlankString.meta({ description: 'Registry endpoint' }),
		username: z.string().optional(),
		password: z.string().optional(),
		project: z.string().optional(),
	})
);

export type Registry = z.input<typeof registrySchema>;

export const jobRegistriesSchema = contract(
	'JobRegistries',
	z
		.object({
			target: registrySchema.optional(),
			mirror: registrySchema.optional(),
			source: registrySchema.optional(),
			destination: registrySchema.optional(),
		})
		.meta({
			description:
				'Fresh credentials for the registries of a running job, keyed by the role each registry plays in its payload',
		})
);

export type JobRegistries = z.input<typeof jobRegistriesSchema>;
