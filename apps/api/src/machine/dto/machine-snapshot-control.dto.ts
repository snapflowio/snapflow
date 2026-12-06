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
import { MACHINE_SNAPSHOT_INVENTORY_LIMITS } from '../constants/machine-snapshot.constants';

export const machineSnapshotInventoryReportSchema = contract(
	'MachineSnapshotInventoryReportDto',
	z.strictObject({
		inventory: z
			.string()
			.max(MACHINE_SNAPSHOT_INVENTORY_LIMITS.maximumDocumentLength)
			.meta({
				description: 'Proto3 JSON of machine.v1alpha1.MachineSnapshotInventory',
			}),
	})
);

export type MachineSnapshotInventoryReportDto = z.output<
	typeof machineSnapshotInventoryReportSchema
>;

export const machineSnapshotRegistryCredentialsSchema = contract(
	'MachineSnapshotRegistryCredentialsDto',
	z.object({
		credentials: z.string().meta({
			description:
				'Proto3 JSON of machine.v1alpha1.SnapshotRegistryCredentials',
		}),
	})
);

export type MachineSnapshotRegistryCredentialsDto = z.input<
	typeof machineSnapshotRegistryCredentialsSchema
>;
