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
import { positiveInteger } from '../../../common/dto/fields/number.field';
import { sha256Digest } from '../../../usage/schemas/machine-usage-envelope.schema';
import { guestCapabilitySchema } from '../../../workload/enums/guest-capability.enum';
import { exactlyOneOf, nonBlankString } from '../fields/machine-contract.field';

export const templatePreparationSchema = contract(
	'TemplatePreparation',
	z.object({
		cpuQuota: positiveInteger,
		memoryQuota: positiveInteger,
		storageQuota: positiveInteger,
		capabilities: z.array(guestCapabilitySchema),
	})
);

export type TemplatePreparation = z.input<typeof templatePreparationSchema>;

export const imageRegistrySourceSchema = contract(
	'ImageRegistrySource',
	z.object({ registryId: z.uuid().optional() })
);

export const imageLocalSourceSchema = contract(
	'ImageLocalSource',
	z.object({})
);

const DESIRED_IMAGE_SOURCES = ['registry', 'local'] as const;

export const desiredImageSchema = contract(
	'DesiredImage',
	z
		.object({
			ref: nonBlankString,
			digest: sha256Digest.optional(),
			registry: imageRegistrySourceSchema.optional(),
			local: imageLocalSourceSchema.optional(),
			template: templatePreparationSchema.optional(),
		})
		.superRefine(exactlyOneOf(DESIRED_IMAGE_SOURCES))
		.meta({
			description:
				'An image the machine holds; exactly one of registry or local is set',
		})
);

export type DesiredImage = z.input<typeof desiredImageSchema>;
