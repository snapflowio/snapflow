/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	snapshotDeletedWebhook,
	snapshotStateWebhook,
} from '../../webhook/utils/domain-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import { SnapshotEvents } from '../constants/snapshot-events.constants';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';
import { SnapshotCreatedEvent } from '../events/snapshot-created.event';
import { SnapshotRemovedEvent } from '../events/snapshot-removed.event';
import { SnapshotStateUpdatedEvent } from '../events/snapshot-state-updated.event';
import { SnapshotNotFoundException } from '../exceptions/snapshot-not-found.exception';

@Injectable()
export class SnapshotRepository {
	private readonly logger = new Logger(SnapshotRepository.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	async insert(snapshot: Snapshot): Promise<Snapshot> {
		const now = new Date();
		if (!snapshot.createdAt) {
			snapshot.createdAt = now;
		}
		if (!snapshot.updatedAt) {
			snapshot.updatedAt = now;
		}

		await this.entityManager.transactional(
			async (entityManager) => {
				entityManager.persist(snapshot);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		this.committedEvents.publish(
			SnapshotEvents.CREATED,
			new SnapshotCreatedEvent(snapshot)
		);

		return snapshot;
	}

	updateNative(id: string, updateData: Partial<Snapshot>): Promise<number> {
		return this.entityManager.nativeUpdate(
			Snapshot,
			{ id },
			{ ...updateData, updatedAt: new Date() }
		);
	}

	update(
		id: string,
		change: { updateData: Partial<Snapshot>; from?: undefined }
	): Promise<Snapshot>;
	update(
		id: string,
		change: { updateData: Partial<Snapshot>; from: readonly SnapshotState[] }
	): Promise<Snapshot | null>;
	async update(
		id: string,
		{
			updateData,
			from,
		}: { updateData: Partial<Snapshot>; from?: readonly SnapshotState[] }
	): Promise<Snapshot | null> {
		const updated = await this.entityManager.transactional(
			async (manager) => {
				const current = await manager.findOne(
					Snapshot,
					{ id },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!current) throw new SnapshotNotFoundException(id);
				const lockedState = current.state;
				if (from && !from.includes(lockedState)) return null;
				Object.assign(current, updateData);
				current.updatedAt = new Date();
				const publication = snapshotStateWebhook(current, {
					state: lockedState,
				});
				if (publication) await publishWebhook(manager, publication);
				return { snapshot: current, previousState: lockedState };
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		if (!updated) return null;

		this.emitUpdateEvents(updated.snapshot, updated.previousState);

		return updated.snapshot;
	}

	releaseInitialMachine(
		id: string,
		from: readonly SnapshotState[]
	): Promise<Snapshot | null> {
		return this.update(id, {
			updateData: {
				state: SnapshotState.PENDING,
				initialMachineId: null,
				errorReason: null,
			},
			from,
		});
	}

	async removeManyAndFlush(snapshots: readonly Snapshot[]): Promise<void> {
		if (snapshots.length === 0) return;
		await this.entityManager.transactional(
			async (manager) => {
				manager.remove(snapshots);
				await manager.flush();
				const deletedAt = await databaseNow(manager);
				for (const snapshot of snapshots) {
					const publication = snapshotDeletedWebhook(snapshot, deletedAt);
					if (publication) await publishWebhook(manager, publication);
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		for (const snapshot of snapshots) {
			this.committedEvents.publish(
				SnapshotEvents.REMOVED,
				new SnapshotRemovedEvent(snapshot)
			);
		}
	}

	private emitUpdateEvents(
		updatedSnapshot: Snapshot,
		previousState: Snapshot['state']
	): void {
		if (previousState !== updatedSnapshot.state) {
			this.committedEvents.publish(
				SnapshotEvents.STATE_UPDATED,
				new SnapshotStateUpdatedEvent(
					updatedSnapshot,
					previousState,
					updatedSnapshot.state
				)
			);
		}
	}
}
