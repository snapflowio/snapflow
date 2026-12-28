/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { MachineImageInventory } from '../../../machine/dto/contract/image-inventory.dto';
import type { Machine } from '../../../machine/entities/machine.entity';
import type { MachineSession } from '../../../machine/entities/machine-session.entity';
import { MachineSessionService } from '../../../machine/services/connection/machine-session.service';
import { DesiredSnapshotSetService } from '../../../machine/services/desired-state/desired-snapshot-set.service';
import { inventorySnapshots } from '../../../machine/utils/desired-state/machine-snapshot-inventory.util';
import { Snapshot } from '../../entities/snapshot.entity';
import { SnapshotMachine } from '../../entities/snapshot-machine.entity';
import { SnapshotMachineState } from '../../enums/snapshot-machine-state.enum';
import { SnapshotState } from '../../enums/snapshot-state.enum';
import {
	publishSnapshotBuildSettled,
	SnapshotBuildSettledEvent,
} from '../../events/snapshot-build-settled.event';
import { SnapshotActivationService } from './snapshot-activation.service';

@Injectable()
export class MachineSnapshotInventoryService {
	private readonly logger = new Logger(MachineSnapshotInventoryService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService,
		private readonly desiredSnapshots: DesiredSnapshotSetService,
		private readonly activation: SnapshotActivationService,
		private readonly config: TypedConfigService,
		private readonly eventEmitter: EventEmitter2
	) {}

	async report(
		machineId: string,
		session: MachineSession,
		inventory: MachineImageInventory
	): Promise<void> {
		const reported = inventorySnapshots(inventory);
		const stored = await this.entityManager.transactional(async (manager) => {
			const observedAt = await databaseNow(manager);
			const machine = await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				observedAt
			);
			const assigned = await this.assignedRefs(manager, machine);
			const snapshots = reported.filter(({ snapshotRef }) =>
				assigned.has(snapshotRef)
			);
			const heldRefs = snapshots
				.filter(({ state }) => state === SnapshotMachineState.PRESENT)
				.map(({ snapshotRef }) => snapshotRef);
			const previouslyHeld = await manager.find(
				SnapshotMachine,
				{ machineId, state: SnapshotMachineState.PRESENT },
				{ fields: ['snapshotRef', 'observedAt'] }
			);
			const heldSince = new Map(
				previouslyHeld.map((held) => [held.snapshotRef, held.observedAt])
			);
			if (snapshots.length === 0) {
				await manager.nativeDelete(SnapshotMachine, { machineId });
			} else {
				await manager.nativeDelete(SnapshotMachine, {
					machineId,
					snapshotRef: {
						$nin: snapshots.map(({ snapshotRef }) => snapshotRef),
					},
				});
				await manager.upsertMany(
					SnapshotMachine,
					snapshots.map((snapshot) => ({
						...snapshot,
						machineId,
						observedAt:
							snapshot.state === SnapshotMachineState.PRESENT
								? (heldSince.get(snapshot.snapshotRef) ?? observedAt)
								: observedAt,
					})),
					{ onConflictFields: ['machineId', 'snapshotRef'] }
				);
			}
			return {
				machine,
				heldRefs,
				newlyHeldRefs: heldRefs.filter((ref) => !heldSince.has(ref)),
			};
		});
		await this.activation.activateHeldBy(stored.machine, stored.heldRefs);
		if (stored.newlyHeldRefs.length === 0) return;
		publishSnapshotBuildSettled(
			this.eventEmitter,
			this.logger,
			new SnapshotBuildSettledEvent(machineId, stored.newlyHeldRefs)
		);
	}

	private async assignedRefs(
		manager: EntityManager,
		machine: Machine
	): Promise<Set<string>> {
		const assigned = await this.desiredSnapshots.refsForMachine(
			manager,
			machine
		);
		const initial = await manager.find(
			Snapshot,
			{
				initialMachineId: machine.id,
				state: { $ne: SnapshotState.REMOVING },
			},
			{ fields: ['ref', 'buildInfo'] }
		);
		for (const snapshot of initial) {
			if (snapshot.ref) assigned.add(snapshot.ref);
			if (snapshot.buildInfo) assigned.add(snapshot.buildInfo.snapshotRef);
		}
		const defaultSandboxImage = this.config.get('sandboxes.defaultImage');
		if (defaultSandboxImage) assigned.add(defaultSandboxImage);
		return assigned;
	}
}
