/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { truncateErrorMessage } from '../../../common/utils/error/truncate-error-message.util';
import type { SnapshotMachineState } from '../../../snapshot/enums/snapshot-machine-state.enum';
import { MACHINE_SNAPSHOT_INVENTORY_LIMITS } from '../../constants/machine-snapshot.constants';
import type {
	MachineSnapshotInventory,
	ObservedSnapshot,
	PreparedTemplate,
} from '../../dto/contract/snapshot-inventory.dto';

interface InventorySnapshot {
	snapshotRef: string;
	state: SnapshotMachineState;
	digest: string | null;
	sizeBytes: number;
	errorReason: string | null;
	preparedTemplate: PreparedTemplate | null;
}

export function inventorySnapshots(
	inventory: MachineSnapshotInventory
): InventorySnapshot[] {
	return inventory.snapshots.map(inventorySnapshot);
}

function inventorySnapshot(snapshot: ObservedSnapshot): InventorySnapshot {
	return {
		snapshotRef: snapshot.ref,
		state: snapshot.state,
		digest: snapshot.digest ?? null,
		sizeBytes: snapshot.sizeBytes,
		errorReason: snapshot.errorReason
			? truncateErrorMessage(
					snapshot.errorReason,
					MACHINE_SNAPSHOT_INVENTORY_LIMITS.maximumErrorReasonLength
				)
			: null,
		preparedTemplate: snapshot.template
			? {
					...snapshot.template,
					capabilities: [...snapshot.template.capabilities].sort(),
				}
			: null,
	};
}
