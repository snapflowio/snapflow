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
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import {
	FORCED_STOP,
	GRACEFUL_STOP,
} from '../../workload/constants/workload-stop.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { WorkloadLifecycleService } from '../../workload/services/lifecycle/workload-lifecycle.service';
import {
	RELEASED_ABUSE_CONTROLS,
	type WorkloadAbuseControls,
	WorkloadNetworkControlService,
} from '../../workload/services/runtime/workload-network-control.service';
import type { AbuseCase } from '../entities/abuse-case.entity';
import type { AbuseCaseOwner } from '../queries/open-abuse-case.query';
import {
	abuseCaseHolds,
	abuseCaseNetworkControls,
} from '../utils/abuse-controls.util';

@Injectable()
export class AbuseEnforcementService {
	private readonly logger = new Logger(AbuseEnforcementService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly networkControls: WorkloadNetworkControlService,
		private readonly lifecycle: WorkloadLifecycleService
	) {}

	async enforce(abuseCase: AbuseCase): Promise<void> {
		if (abuseCase.terminatedAt !== null) {
			await this.terminate(abuseCase);
			return;
		}
		const controls = abuseCaseNetworkControls(abuseCase);
		const held = abuseCaseHolds(abuseCase);
		const stop = abuseCase.manual ? FORCED_STOP : GRACEFUL_STOP;
		await this.onLiveWorkloads(abuseCase, async ({ id }) => {
			if (controls) await this.applyControls(id, controls);
			if (held) await this.lifecycle.holdForAbuse(id, stop);
		});
	}

	private async terminate(owner: AbuseCaseOwner): Promise<void> {
		await this.onLiveWorkloads(owner, async (workload) => {
			if (workload.desiredState === WorkloadDesiredState.DESTROYED) return;
			try {
				await this.lifecycle.destroy(workload);
			} catch (error) {
				await this.lifecycle.holdForAbuse(workload.id);
				throw error;
			}
		});
	}

	async release(owner: AbuseCaseOwner): Promise<void> {
		for (const { id } of await this.liveWorkloads(owner)) {
			await this.releaseWorkload(id);
		}
	}

	async releaseWorkload(workloadId: string): Promise<void> {
		try {
			await this.applyControls(workloadId, RELEASED_ABUSE_CONTROLS);
		} catch (error) {
			this.logger.warn(
				`Could not release the abuse controls of workload ${workloadId}: ${errorMessage(error)}`
			);
		}
	}

	liveWorkloads(
		{ ownerKind, ownerId }: AbuseCaseOwner,
		manager: EntityManager = this.entityManager.fork()
	): Promise<Workload[]> {
		return manager.find(
			Workload,
			{ ownerKind, ownerId, state: { $ne: WorkloadState.DESTROYED } },
			{ orderBy: { createdAt: 'DESC' } }
		);
	}

	private async applyControls(
		workloadId: string,
		controls: WorkloadAbuseControls
	): Promise<void> {
		await this.entityManager
			.fork()
			.transactional(() =>
				this.networkControls.applyAbuseControls(workloadId, controls)
			);
	}

	private async onLiveWorkloads(
		owner: AbuseCaseOwner,
		operation: (workload: Workload) => Promise<unknown>
	): Promise<void> {
		const results = await settleSequentially(
			await this.liveWorkloads(owner),
			operation
		);
		const failed = results.find((result) => result.status === 'rejected');
		if (failed) throw failed.reason;
	}
}
