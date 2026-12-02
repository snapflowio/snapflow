/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { addMilliseconds } from '../../../common/utils/time.util';
import { MACHINE_SNAPSHOT_TARGETS } from '../../../machine/constants/machine-snapshot.constants';
import type { Snapshot } from '../../entities/snapshot.entity';
import {
	activeGeneralSnapshotExists,
	eligibleMachineCount,
	foreignPropagationTargetIds,
	MachinePool,
	scaleDownTargetIds,
	targetedMachineCount,
	untargetedMachineIds,
} from '../../queries/snapshot-machine-selection.query';

@Injectable()
export class SnapshotMachineSelectionService {
	constructor(private readonly entityManager: EntityManager) {}

	async propagationCandidates(snapshot: Snapshot): Promise<string[]> {
		const { ref } = snapshot;
		if (!ref) return [];
		const ownerCandidates = snapshot.organizationId
			? await untargetedMachineIds(
					this.entityManager,
					snapshot,
					ref,
					MachinePool.OWNER,
					MACHINE_SNAPSHOT_TARGETS.assignmentBatchSize
				)
			: [];
		const remainingCapacity =
			MACHINE_SNAPSHOT_TARGETS.assignmentBatchSize - ownerCandidates.length;
		if (remainingCapacity === 0) return ownerCandidates;
		if (!(await this.publiclyShared(snapshot))) return ownerCandidates;
		const marketplaceTarget = Math.ceil(
			(await eligibleMachineCount(
				this.entityManager,
				snapshot,
				MachinePool.MARKETPLACE
			)) * MACHINE_SNAPSHOT_TARGETS.propagationFactor
		);
		const targeted = await targetedMachineCount(
			this.entityManager,
			snapshot,
			ref,
			MachinePool.MARKETPLACE
		);
		const marketplaceLimit = Math.min(
			remainingCapacity,
			Math.max(0, marketplaceTarget - targeted)
		);
		const marketplaceCandidates =
			marketplaceLimit === 0
				? []
				: await untargetedMachineIds(
						this.entityManager,
						snapshot,
						ref,
						MachinePool.MARKETPLACE,
						marketplaceLimit
					);
		return [...ownerCandidates, ...marketplaceCandidates];
	}

	async scaleDownCandidates(snapshot: Snapshot): Promise<string[]> {
		const { ref } = snapshot;
		if (!ref) return [];
		if (!(await this.publiclyShared(snapshot))) {
			return foreignPropagationTargetIds(this.entityManager, {
				ref,
				organizationId: snapshot.organizationId ?? null,
				limit: MACHINE_SNAPSHOT_TARGETS.scaleDownBatchSize,
			});
		}
		const eligible = await eligibleMachineCount(
			this.entityManager,
			snapshot,
			MachinePool.MARKETPLACE
		);
		if (eligible === 0) return [];
		const protectedAfter = addMilliseconds(
			new Date(),
			-MACHINE_SNAPSHOT_TARGETS.scaleDownProtectionMilliseconds
		);
		const targeted = await targetedMachineCount(
			this.entityManager,
			snapshot,
			ref,
			MachinePool.MARKETPLACE,
			protectedAfter
		);
		const target = Math.ceil(
			MACHINE_SNAPSHOT_TARGETS.propagationFactor * eligible
		);
		if (
			targeted <=
			Math.ceil(target * MACHINE_SNAPSHOT_TARGETS.scaleDownExcessFactor)
		) {
			return [];
		}
		return scaleDownTargetIds(this.entityManager, snapshot, ref, {
			protectedAfter,
			limit: Math.min(
				targeted - target,
				MACHINE_SNAPSHOT_TARGETS.scaleDownBatchSize
			),
		});
	}

	private async publiclyShared(snapshot: Snapshot): Promise<boolean> {
		if (snapshot.general) return true;
		return activeGeneralSnapshotExists(this.entityManager, snapshot.ref);
	}
}
