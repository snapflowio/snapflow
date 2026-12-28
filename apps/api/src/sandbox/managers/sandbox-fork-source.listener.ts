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
import { OnEvent } from '@nestjs/event-emitter';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { WorkloadEvents } from '../../workload/constants/workload-events.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { WorkloadForkingSyncEvent } from '../../workload/events/workload-forking-sync.event';
import { WorkloadStateUpdatedEvent } from '../../workload/events/workload-state-updated.event';
import { WorkloadConflictException } from '../../workload/exceptions/workload-conflict.exception';
import { WorkloadRepository } from '../../workload/repositories/workload.repository';
import { SandboxFork } from '../entities/sandbox-fork.entity';
import { hasCreatingForkChild } from '../queries/sandbox-fork.query';

@Injectable()
export class SandboxForkSourceListener {
	private readonly logger = new Logger(SandboxForkSourceListener.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository
	) {}

	@OnEvent(WorkloadEvents.STATE_UPDATED)
	@IsolatedEntityManagerContext()
	async handleForkChildStateUpdated(
		event: WorkloadStateUpdatedEvent
	): Promise<void> {
		if (event.oldState !== WorkloadState.CREATING) return;
		const fork = await this.entityManager
			.getRepository(SandboxFork)
			.findOne({ childId: event.workload.id });
		if (!fork) return;
		const source = await this.entityManager.findOne(Workload, {
			id: fork.parentId,
		});
		if (source) await this.settle(source);
	}

	@OnAsyncEvent({ event: WorkloadEvents.FORKING_SYNC })
	async handleForkingSync(event: WorkloadForkingSyncEvent): Promise<void> {
		const source = await this.entityManager.findOne(Workload, {
			id: event.workloadId,
		});
		if (source) await this.settle(source);
	}

	private async settle(source: Workload): Promise<void> {
		if (
			source.state !== WorkloadState.FORKING ||
			(await hasCreatingForkChild(this.entityManager, source.id))
		) {
			return;
		}
		const restingState = source.restingState();
		if (!restingState) {
			this.logger.warn(
				`Fork source ${source.id} has no resting state for desired state ${source.desiredState}`
			);
			return;
		}
		try {
			await this.workloadRepository.updateWhere(source.id, {
				updateData: { state: restingState },
				whereCondition: { state: WorkloadState.FORKING },
			});
		} catch (error) {
			if (!(error instanceof WorkloadConflictException)) throw error;
		}
	}
}
