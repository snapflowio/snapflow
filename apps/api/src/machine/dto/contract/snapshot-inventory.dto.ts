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
import { snapshotMachineStateSchema } from '../../../snapshot/enums/snapshot-machine-state.enum';
import { MACHINE_SNAPSHOT_INVENTORY_LIMITS } from '../../constants/machine-snapshot.constants';
import { requireUnique, uint64 } from '../fields/machine-contract.field';
import { registrySchema } from './registry.dto';

export const preparedTemplateSchema = contract(
	'PreparedTemplate',
	z.strictObject({
		key: z.string().nonempty(),
		cpuQuota: positiveInteger,
		memoryQuota: positiveInteger,
		storageQuota: positiveInteger,
		capabilities: z.array(sandboxCapabilitySchema),
	})
);

export type PreparedTemplate = z.output<typeof preparedTemplateSchema>;

export const observedSnapshotSchema = contract(
	'ObservedSnapshot',
	z.strictObject({
		ref: z.string().nonempty(),
		state: snapshotMachineStateSchema,
		digest: z.string().optional(),
		sizeBytes: uint64,
		errorReason: z.string().optional(),
		template: preparedTemplateSchema.optional(),
	})
);

export type ObservedSnapshot = z.output<typeof observedSnapshotSchema>;

export const machineSnapshotInventorySchema = contract(
	'MachineSnapshotInventory',
	z
		.strictObject({
			desiredStateRevision: uint64,
			snapshots: z
				.array(observedSnapshotSchema)
				.max(MACHINE_SNAPSHOT_INVENTORY_LIMITS.maximumSnapshotsPerReport),
		})
		.superRefine((inventory, context) =>
			requireUnique(
				context,
				inventory.snapshots,
				(snapshot) => snapshot.ref,
				'snapshots'
			)
		)
);

export type MachineSnapshotInventory = z.output<
	typeof machineSnapshotInventorySchema
>;

export const snapshotRegistryCredentialsSchema = contract(
	'SnapshotRegistryCredentials',
	z.object({ registryId: z.uuid(), registry: registrySchema })
);

export type SnapshotRegistryCredentials = z.input<
	typeof snapshotRegistryCredentialsSchema
>;
