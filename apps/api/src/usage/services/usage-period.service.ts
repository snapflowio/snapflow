/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { millisecondsBetween } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import type { Workload } from '../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import {
	START_MINIMUM_MILLIS,
	UsageMode,
} from '../constants/usage-lifecycle.constants';
import { WorkloadUsagePeriod } from '../entities/workload-usage-period.entity';
import { usageAttribution } from '../queries/usage-attribution.query';
import type { UsageSession } from '../types/usage-session.types';
import { remainingMinimum } from '../utils/billable-window.util';
import { usagePeriodMatches } from '../utils/usage-period-match.util';
import { UsagePeriodFinalizer } from './usage-period-finalizer.service';

function nextSession(
	current: WorkloadUsagePeriod | null,
	mode: UsageMode,
	boundary: Date
): UsageSession {
	if (mode !== UsageMode.FULL) {
		return { runningSince: null, minimumMillis: 0 };
	}
	return current?.mode === UsageMode.FULL
		? { runningSince: current.runningSince, minimumMillis: 0 }
		: { runningSince: boundary, minimumMillis: START_MINIMUM_MILLIS };
}

@Injectable()
export class UsagePeriodService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly finalizer: UsagePeriodFinalizer
	) {}

	async transition(
		workload: Workload,
		mode: UsageMode | null,
		entityManager: EntityManager = this.entityManager
	): Promise<void> {
		await entityManager.transactional(
			async (manager) => {
				const current = await this.lockOpen(manager, workload.id);
				if (
					current &&
					mode !== null &&
					(await this.isCurrent(manager, current, workload, mode))
				) {
					return;
				}
				const boundary = await databaseNow(manager);
				if (current) await this.close(manager, current, boundary);
				if (mode === null) return;
				await this.open(
					manager,
					workload,
					mode,
					boundary,
					nextSession(current, mode, boundary)
				);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async isCurrent(
		manager: EntityManager,
		period: WorkloadUsagePeriod,
		workload: Workload,
		mode: UsageMode
	): Promise<boolean> {
		const placement = await manager.findOne(
			WorkloadPlacement,
			{ workloadId: workload.id, releasedAt: null },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		return (
			placement !== null &&
			usagePeriodMatches(period, { workload, placement, mode })
		);
	}

	async lockOpen(
		manager: EntityManager,
		workloadId: string
	): Promise<WorkloadUsagePeriod | null> {
		return manager.findOne(
			WorkloadUsagePeriod,
			{ workloadId, endAt: null },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
	}

	async open(
		manager: EntityManager,
		workload: Workload,
		mode: UsageMode,
		startAt: Date,
		session: UsageSession
	): Promise<void> {
		if (!workload.machineId) {
			throw new Error(
				`Billable workload ${workload.id} has no assigned machine`
			);
		}
		if (await this.lockOpen(manager, workload.id)) return;
		const placement = await manager.findOne(
			WorkloadPlacement,
			{ workloadId: workload.id, releasedAt: null },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		if (!placement || placement.machineId !== workload.machineId) {
			throw new Error(
				`Billable workload ${workload.id} has no matching active placement`
			);
		}
		const placementPrice = await manager.findOne(PlacementPrice, {
			workloadId: workload.id,
			placementId: placement.id,
			endedAt: null,
		});
		if (!placementPrice) {
			throw new Error(
				`Billable workload ${workload.id} has no open placement price`
			);
		}
		const fullUsage = mode === UsageMode.FULL;
		const usagePeriod = new WorkloadUsagePeriod();
		usagePeriod.id = randomUUID();
		usagePeriod.workloadId = workload.id;
		Object.assign(usagePeriod, await usageAttribution(manager, workload));
		usagePeriod.startAt = startAt;
		usagePeriod.endAt = null;
		usagePeriod.cpu = fullUsage ? workload.cpu : 0;
		usagePeriod.gpu = fullUsage ? workload.gpu : 0;
		usagePeriod.gpuType = fullUsage ? (workload.gpuType ?? null) : null;
		usagePeriod.mem = fullUsage ? workload.mem : 0;
		usagePeriod.disk = workload.disk;
		usagePeriod.customerOrganizationId = workload.organizationId;
		usagePeriod.hostOrganizationId = placementPrice.hostOrganizationId;
		usagePeriod.placementId = placement.id;
		usagePeriod.machineId = placement.machineId;
		usagePeriod.assignmentGeneration = placement.assignmentGeneration;
		usagePeriod.placementPriceId = placementPrice.id;
		usagePeriod.mode = mode;
		usagePeriod.minimumMillis = session.minimumMillis;
		usagePeriod.runningSince = fullUsage ? session.runningSince : null;
		manager.persist(usagePeriod);
	}

	async split(
		manager: EntityManager,
		current: WorkloadUsagePeriod,
		workload: Workload,
		boundary: Date
	): Promise<void> {
		const carried = remainingMinimum(
			current.minimumMillis,
			millisecondsBetween(current.startAt, boundary)
		);
		current.minimumMillis -= carried;
		await this.close(manager, current, boundary);
		await this.open(manager, workload, current.mode, boundary, {
			runningSince: current.runningSince,
			minimumMillis: carried,
		});
	}

	async splitAtReprice(
		manager: EntityManager,
		workload: Workload
	): Promise<void> {
		const current = await this.lockOpen(manager, workload.id);
		if (!current) return;
		const { endedAt } = await manager.findOneOrFail(PlacementPrice, {
			id: current.placementPriceId,
		});
		if (!endedAt) return;
		await this.split(
			manager,
			current,
			workload,
			new Date(Math.max(endedAt.getTime(), current.startAt.getTime()))
		);
	}

	async close(
		manager: EntityManager,
		usagePeriod: WorkloadUsagePeriod,
		endAt: Date
	): Promise<void> {
		usagePeriod.endAt = endAt;
		await manager.flush();
		await this.finalizer.finalize(manager, usagePeriod);
		manager.remove(usagePeriod);
	}
}
