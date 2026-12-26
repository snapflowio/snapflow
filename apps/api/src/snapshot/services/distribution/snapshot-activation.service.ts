/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { recordOperationDuration } from '../../../infra/logging/utils/operation-observability.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineSnapshotTargetReason } from '../../../machine/enums/machine-snapshot-target-reason.enum';
import { MachineSnapshotTargetService } from '../../../machine/services/desired-state/machine-snapshot-target.service';
import { snapshotTemplatePreparation } from '../../../machine/utils/desired-state/snapshot-template.util';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { SNAPSHOT_PUBLISHING_STATES } from '../../constants/snapshot.constants';
import { Snapshot } from '../../entities/snapshot.entity';
import { SnapshotMachine } from '../../entities/snapshot-machine.entity';
import { SnapshotMachineState } from '../../enums/snapshot-machine-state.enum';
import { SnapshotState } from '../../enums/snapshot-state.enum';
import { SnapshotRepository } from '../../repositories/snapshot.repository';

const PUBLICATION_JOB_TYPES = [JobType.BUILD_IMAGE, JobType.PUBLISH_SNAPSHOT];
const ACTIVATION_DELAY_OPERATION = 'snapshot.activation.delay';

@Injectable()
export class SnapshotActivationService {
	private readonly logger = new Logger(SnapshotActivationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly targets: MachineSnapshotTargetService
	) {}

	async activateHeldBy(
		machine: Machine,
		heldRefs: readonly string[]
	): Promise<void> {
		if (heldRefs.length === 0) return;
		const snapshots = await this.entityManager.find(Snapshot, {
			ref: { $in: [...heldRefs] },
			state: { $in: [...SNAPSHOT_PUBLISHING_STATES] },
			initialMachineId: machine.id,
		});
		for (const snapshot of snapshots) {
			await this.activateOn(snapshot, machine);
		}
	}

	async activateIfHeld(snapshot: Snapshot): Promise<void> {
		if (!snapshot.ref || !snapshot.initialMachineId) return;
		const held = await this.entityManager.count(SnapshotMachine, {
			machineId: snapshot.initialMachineId,
			snapshotRef: snapshot.ref,
			state: SnapshotMachineState.PRESENT,
		});
		if (held === 0) return;
		const machine = await this.entityManager.findOne(Machine, {
			id: snapshot.initialMachineId,
		});
		if (machine) await this.activateOn(snapshot, machine);
	}

	private async activateOn(
		snapshot: Snapshot,
		machine: Machine
	): Promise<boolean> {
		if (
			snapshot.size == null ||
			!snapshot.ref ||
			snapshot.initialMachineId !== machine.id ||
			!SNAPSHOT_PUBLISHING_STATES.includes(snapshot.state)
		) {
			return false;
		}
		const ref = snapshot.ref;
		const activatedAt = new Date();
		const activated = await this.snapshotRepository.update(snapshot.id, {
			updateData: {
				state: SnapshotState.ACTIVE,
				errorReason: null,
				lastUsedAt: activatedAt,
			},
			from: SNAPSHOT_PUBLISHING_STATES,
		});
		if (!activated) return false;
		await this.entityManager.transactional((manager) =>
			this.targets.add(manager, {
				machineId: machine.id,
				snapshotRef: ref,
				reason: MachineSnapshotTargetReason.ORIGIN,
				template: snapshotTemplatePreparation(snapshot),
			})
		);
		this.logger.log(
			`Snapshot ${snapshot.id} is active: machine ${machine.id} holds ${ref}`
		);
		await this.recordActivationDelay(snapshot, ref, activatedAt);
		return true;
	}

	private async recordActivationDelay(
		snapshot: Snapshot,
		ref: string,
		activatedAt: Date
	): Promise<void> {
		if (!snapshot.initialMachineId) return;
		const job = await this.entityManager.findOne(
			Job,
			{
				machineId: snapshot.initialMachineId,
				type: { $in: PUBLICATION_JOB_TYPES },
				resourceId: snapshot.buildInfo?.snapshotRef ?? ref,
				status: JobStatus.COMPLETED,
			},
			{ orderBy: { completedAt: QueryOrder.DESC } }
		);
		if (!job?.completedAt) return;
		recordOperationDuration(
			ACTIVATION_DELAY_OPERATION,
			Math.max(0, millisecondsBetween(job.completedAt, activatedAt)),
			{ 'job.type': job.type }
		);
	}
}
