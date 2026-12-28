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
import { errorMessage } from '../../../common/utils/error/error.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { MACHINE_HEALTH_STALE_THRESHOLD_MS } from '../../../machine/constants/machine.constants';
import { MACHINE_RELIABILITY_EVENT_KIND } from '../../../machine/constants/machine-reliability.constants';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineReliabilityService } from '../../../machine/services/qualification/machine-reliability.service';
import { EARLY_FAILURE_WINDOW_MILLISECONDS } from '../../../usage/constants/usage-accounting.constants';
import { WorkloadUsagePeriod } from '../../../usage/entities/workload-usage-period.entity';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import {
	BillingAdjustmentReasonCode,
	BillingEvidenceStatus,
} from '../../constants/billing.constants';
import { BillingLineItem } from '../../entities/billing-line-item.entity';
import { EarlySessionFailure } from '../../entities/early-session-failure.entity';
import {
	earlyFailedPeriods,
	openEarlyFailures,
	type SessionPeriod,
} from '../../queries/early-session-failure.query';
import { BillingLineAdjustmentService } from '../line-item/billing-line-adjustment.service';

const EARLY_FAILURE_ACTOR = 'system:early-session-failure';

type FailedPeriod = SessionPeriod &
	Pick<WorkloadUsagePeriod, 'machineId' | 'customerOrganizationId'>;

export type MachineContact = Pick<
	Machine,
	'lastHealthyAt' | 'sessionExpiresAt'
>;

export const MACHINE_CONTACT_FIELDS = [
	'lastHealthyAt',
	'sessionExpiresAt',
] as const satisfies readonly (keyof MachineContact)[];

@Injectable()
export class EarlySessionFailureService {
	private readonly logger = new Logger(EarlySessionFailureService.name);
	private contactSince: Date | undefined;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly adjustments: BillingLineAdjustmentService,
		private readonly reliability: MachineReliabilityService
	) {}

	async covers(
		manager: EntityManager,
		period: FailedPeriod,
		{ lastHealthyAt, sessionExpiresAt }: MachineContact,
		windowEndAt: Date
	): Promise<boolean> {
		if ((await earlyFailedPeriods(manager, [period])).size > 0) return true;
		if (lastHealthyAt === null) return false;
		this.contactSince ??= await databaseNow(manager);
		const contactSince = this.contactSince;
		const heardFrom =
			lastHealthyAt < contactSince && contactSince <= windowEndAt
				? contactSince
				: lastHealthyAt;
		const silentFrom =
			sessionExpiresAt !== null && sessionExpiresAt > heardFrom
				? sessionExpiresAt
				: heardFrom;
		if (
			silentFrom.getTime() + MACHINE_HEALTH_STALE_THRESHOLD_MS >=
			windowEndAt.getTime()
		) {
			return false;
		}
		const startedAt = period.runningSince;
		if (
			startedAt === null ||
			lastHealthyAt.getTime() >=
				startedAt.getTime() + EARLY_FAILURE_WINDOW_MILLISECONDS
		) {
			return false;
		}
		await this.record(manager, period, startedAt, lastHealthyAt);
		return true;
	}

	async detectOpen(): Promise<void> {
		const failures: Error[] = [];
		const manager = this.entityManager.fork();
		try {
			this.contactSince ??= await databaseNow(manager);
			for await (const { id } of openEarlyFailures(manager)) {
				try {
					await this.detect(id);
				} catch (error) {
					failures.push(
						new Error(
							`Checking usage period ${id} for an early session failure failed: ${errorMessage(error)}`,
							{ cause: error }
						)
					);
				}
			}
		} catch (error) {
			this.contactSince = undefined;
			throw error;
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Early session failure detection failed for ${failures.length} usage periods`
			);
		}
	}

	private detect(periodId: string): Promise<void> {
		return this.entityManager.fork().transactional(async (transaction) => {
			const period = await transaction.findOne(WorkloadUsagePeriod, {
				id: periodId,
			});
			if (!period) return;
			const machine = await transaction.findOne(
				Machine,
				{ id: period.machineId },
				{ fields: MACHINE_CONTACT_FIELDS }
			);
			if (!machine) return;
			await this.covers(
				transaction,
				period,
				machine,
				await databaseNow(transaction)
			);
		});
	}

	private async record(
		manager: EntityManager,
		period: FailedPeriod,
		sessionStartedAt: Date,
		lastHealthyAt: Date
	): Promise<void> {
		const inserted = await manager
			.createQueryBuilder(EarlySessionFailure)
			.insert({
				placementId: period.placementId,
				workloadId: period.workloadId,
				assignmentGeneration: period.assignmentGeneration,
				machineId: period.machineId,
				customerOrganizationId: period.customerOrganizationId,
				sessionStartedAt,
				lastHealthyAt,
			})
			.onConflict(['placementId', 'assignmentGeneration', 'sessionStartedAt'])
			.ignore()
			.execute('run');
		if (inserted.affectedRows === 0) return;
		this.logger.warn(
			`Machine ${period.machineId} failed sandbox ${period.workloadId} within the early failure window; the session bills nothing`
		);
		await this.creditSession(manager, period, sessionStartedAt, lastHealthyAt);
		await this.noteReliability(manager, period);
	}

	private async creditSession(
		manager: EntityManager,
		period: FailedPeriod,
		sessionStartedAt: Date,
		lastHealthyAt: Date
	): Promise<void> {
		const lines = await manager.find(BillingLineItem, {
			placementId: period.placementId,
			assignmentGeneration: period.assignmentGeneration,
			evidenceStatus: BillingEvidenceStatus.PENDING,
			periodStart: { $gte: sessionStartedAt, $lte: lastHealthyAt },
		});
		for (const line of lines) {
			const effective = await this.adjustments.effective(manager, line);
			if (!effective.priceMicroUsd.isPositive()) continue;
			await this.adjustments.credit(manager, line, {
				actorId: EARLY_FAILURE_ACTOR,
				amountMicroUsd: effective.priceMicroUsd,
				supplyCostMicroUsd: effective.supplyCostMicroUsd,
				explanation:
					'The machine became unhealthy within ten minutes of the start',
				reasonCode: BillingAdjustmentReasonCode.EARLY_SESSION_FAILURE,
			});
		}
	}

	private async noteReliability(
		manager: EntityManager,
		period: FailedPeriod
	): Promise<void> {
		const placement = await manager.findOne(WorkloadPlacement, {
			id: period.placementId,
		});
		const sandbox = await manager.findOne(Workload, { id: period.workloadId });
		if (!placement || !sandbox) return;
		await this.reliability.recordPlacementObservation(
			manager,
			MACHINE_RELIABILITY_EVENT_KIND.EARLY_SESSION_FAILURE,
			placement,
			sandbox,
			await databaseNow(manager)
		);
	}
}
