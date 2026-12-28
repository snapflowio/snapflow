/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ChangeSet,
	ChangeSetType,
	type EventSubscriber,
	type FlushEventArgs,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { EscrowAutoSweep } from '../../entities/escrow/escrow-auto-sweep.entity';
import { EscrowAutoTopUp } from '../../entities/escrow/escrow-auto-top-up.entity';
import { EscrowContractState } from '../../entities/escrow/escrow-contract-state.entity';
import { HostWithdrawal } from '../../entities/payouts/host-withdrawal.entity';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import type { ProjectionUndo } from '../../types/projection-undo.types';
import {
	createdRowUndo,
	storedRowUndo,
} from '../../utils/events/projection-undo.util';

const PROJECTED_ENTITIES: ReadonlySet<unknown> = new Set([
	EscrowAccount,
	EscrowAutoSweep,
	EscrowAutoTopUp,
	EscrowContractState,
	EscrowSigner,
	HostWithdrawal,
	PaymentChannel,
	SupplierAccount,
]);

type PendingUndo = () => ProjectionUndo;

@Injectable()
export class ProjectionJournalService implements EventSubscriber {
	private readonly recordings = new WeakMap<object, PendingUndo[]>();

	constructor(entityManager: EntityManager) {
		entityManager.getEventManager().registerSubscriber(this);
	}

	async record<Result>(
		manager: EntityManager,
		project: () => Promise<Result>
	): Promise<{ result: Result; undo: ProjectionUndo[] }> {
		const unitOfWork = manager.getUnitOfWork();
		const pending: PendingUndo[] = [];
		this.recordings.set(unitOfWork, pending);
		try {
			const result = await project();
			await manager.flush();
			return { result, undo: pending.map((resolve) => resolve()) };
		} finally {
			this.recordings.delete(unitOfWork);
		}
	}

	async onFlush({ em, uow }: FlushEventArgs): Promise<void> {
		const pending = this.recordings.get(uow);
		if (!pending) return;
		for (const change of uow.getChangeSets() as ChangeSet<object>[]) {
			if (!PROJECTED_ENTITIES.has(change.meta.class)) continue;
			if (change.type === ChangeSetType.CREATE) {
				pending.push(() => createdRowUndo(change));
				continue;
			}
			const undo = await storedRowUndo(em as EntityManager, change);
			pending.push(() => undo);
		}
	}
}
