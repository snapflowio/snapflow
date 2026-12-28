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
import { snapshotMachineStateSchema } from '../../../snapshot/enums/snapshot-machine-state.enum';
import { guestCapabilitySchema } from '../../../workload/enums/guest-capability.enum';
import { MACHINE_IMAGE_INVENTORY_LIMITS } from '../../constants/machine-snapshot.constants';
import { requireUnique, uint64 } from '../fields/machine-contract.field';
import { registrySchema } from './registry.dto';

export const preparedTemplateSchema = contract(
	'PreparedTemplate',
	z.strictObject({
		key: z.string().nonempty(),
		cpuQuota: positiveInteger,
		memoryQuota: positiveInteger,
		storageQuota: positiveInteger,
		capabilities: z.array(guestCapabilitySchema),
	})
);

export type PreparedTemplate = z.output<typeof preparedTemplateSchema>;

export const observedImageSchema = contract(
	'ObservedImage',
	z.strictObject({
		ref: z.string().nonempty(),
		state: snapshotMachineStateSchema,
		digest: z.string().optional(),
		sizeBytes: uint64,
		errorReason: z.string().optional(),
		template: preparedTemplateSchema.optional(),
	})
);

export type ObservedImage = z.output<typeof observedImageSchema>;

export const machineImageInventorySchema = contract(
	'MachineImageInventory',
	z
		.strictObject({
			desiredStateRevision: uint64,
			images: z
				.array(observedImageSchema)
				.max(MACHINE_IMAGE_INVENTORY_LIMITS.maximumImagesPerReport),
		})
		.superRefine((inventory, context) =>
			requireUnique(context, inventory.images, (image) => image.ref, 'images')
		)
);

export type MachineImageInventory = z.output<
	typeof machineImageInventorySchema
>;

export const imageRegistryCredentialsSchema = contract(
	'ImageRegistryCredentials',
	z.object({ registryId: z.uuid(), registry: registrySchema })
);

export type ImageRegistryCredentials = z.input<
	typeof imageRegistryCredentialsSchema
>;
