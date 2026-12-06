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
import { sandboxCapabilitySchema } from '../../../sandbox/enums/sandbox-capability.enum';
import { snapshotRetentionSchema } from '../../../snapshot/enums/snapshot-retention.enum';
import { sha256Digest } from '../../../usage/schemas/machine-usage-envelope.schema';
import { exactlyOneOf, nonBlankString } from '../fields/machine-contract.field';

export const templatePreparationSchema = contract(
	'TemplatePreparation',
	z.object({
		cpuQuota: positiveInteger,
		memoryQuota: positiveInteger,
		storageQuota: positiveInteger,
		capabilities: z.array(sandboxCapabilitySchema),
	})
);

export type TemplatePreparation = z.input<typeof templatePreparationSchema>;

export const snapshotRegistrySourceSchema = contract(
	'SnapshotRegistrySource',
	z.object({ registryId: z.uuid().optional() })
);

export const snapshotLocalSourceSchema = contract(
	'SnapshotLocalSource',
	z.object({})
);

const DESIRED_SNAPSHOT_SOURCES = ['registry', 'local'] as const;

export const desiredSnapshotSchema = contract(
	'DesiredSnapshot',
	z
		.object({
			ref: nonBlankString,
			digest: sha256Digest.optional(),
			registry: snapshotRegistrySourceSchema.optional(),
			local: snapshotLocalSourceSchema.optional(),
			template: templatePreparationSchema.optional(),
			retention: snapshotRetentionSchema,
		})
		.superRefine(exactlyOneOf(DESIRED_SNAPSHOT_SOURCES))
		.meta({
			description:
				'A snapshot the machine holds; exactly one of registry or local is set',
		})
);

export type DesiredSnapshot = z.input<typeof desiredSnapshotSchema>;
