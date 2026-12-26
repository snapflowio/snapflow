/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { addMilliseconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS } from '../../../machine/constants/machine-usage.constants';
import { MachineVolumeReading } from '../../../usage/entities/machine-volume-reading.entity';
import { VolumeUsagePeriod } from '../../../usage/entities/volume-usage-period.entity';
import {
	dueAfter,
	reconcileDue,
} from '../../../usage/utils/reconcile-due.util';
import {
	deferFailedReconciliation,
	scheduleNextReconciliation,
} from '../../../usage/utils/reconciliation-schedule.util';
import {
	BillingLineSourceType,
	VOLUME_USAGE,
} from '../../constants/billing.constants';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import {
	attestVolumeWindow,
	volumeEvidenceBundle,
	volumeSource,
} from '../../utils/evidence/volume-evidence.util';
import { volumePriceTerms } from '../../utils/volume-usage-charge.util';
import { BillingAttestationService } from '../evidence/billing-attestation.service';
import { BillingEvidenceBundleService } from '../evidence/billing-evidence-bundle.service';
import { BillingLineItemService } from '../line-item/billing-line-item.service';

@Injectable()
export class VolumeUsageReconciliationService {
	private readonly logger = new Logger(VolumeUsageReconciliationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly billingLines: BillingLineItemService,
		private readonly evidenceBundles: BillingEvidenceBundleService,
		private readonly attestations: BillingAttestationService
	) {}

	async reconcilePending(): Promise<void> {
		const pages = this.entityManager.fork();
		const observedAt = await databaseNow(pages);
		await reconcileDue({
			subject: 'volume usage',
			logger: this.logger,
			batchSize: VOLUME_USAGE.BATCH_SIZE,
			page: async (after) =>
				(
					await pages.find(VolumeUsagePeriod, dueAfter(observedAt, after), {
						fields: ['id', 'nextReconcileAt'],
						orderBy: { nextReconcileAt: QueryOrder.ASC, id: QueryOrder.ASC },
						limit: VOLUME_USAGE.BATCH_SIZE,
						disableIdentityMap: true,
					})
				).flatMap(({ id, nextReconcileAt }) =>
					nextReconcileAt ? [{ id, nextReconcileAt }] : []
				),
			reconcile: (id) => this.reconcile(id),
			defer: (id) => this.deferAfterFailure(id),
		});
	}

	private async reconcile(periodId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const period = await this.lockPending(manager, periodId);
			if (!period) return;
			const line = await this.billingLines.findRequired(
				manager,
				BillingLineSourceType.VOLUME_USAGE_PERIOD,
				period.id,
				LockMode.PESSIMISTIC_WRITE
			);
			const terms = volumePriceTerms(period);
			const source = volumeSource(period, line);
			const readings = await this.readings(manager, line, period.volumeId);
			const attestation = attestVolumeWindow(source, terms, readings);
			const observedAt = await databaseNow(manager);
			if (
				attestation.creditMicroUsd.isPositive() &&
				observedAt < attestationDeadline(line)
			) {
				scheduleNextReconciliation(period, observedAt);
				return;
			}
			const bundle = await this.evidenceBundles.record(
				manager,
				volumeEvidenceBundle(source, line, readings, attestation, observedAt)
			);
			await this.attestations.corroborate(
				manager,
				line,
				bundle,
				attestation,
				observedAt,
				{
					placementPriceId: null,
					priceCardId: period.priceCardId,
					terms,
				}
			);
			period.nextReconcileAt = null;
		});
	}

	private lockPending(
		manager: EntityManager,
		periodId: string
	): Promise<VolumeUsagePeriod | null> {
		return manager.findOne(
			VolumeUsagePeriod,
			{ id: periodId, nextReconcileAt: { $ne: null } },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
	}

	private readings(
		manager: EntityManager,
		line: BillingLineItem,
		volumeId: string
	): Promise<MachineVolumeReading[]> {
		return manager.find(
			MachineVolumeReading,
			{
				machineId: line.machineId,
				volumeId,
				sampledAt: {
					$gte: addMilliseconds(
						line.periodStart,
						-MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS
					),
					$lte: attestationDeadline(line),
				},
			},
			{ orderBy: { sampledAt: QueryOrder.ASC } }
		);
	}

	private async deferAfterFailure(periodId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const period = await this.lockPending(manager, periodId);
			if (period) {
				deferFailedReconciliation(period, await databaseNow(manager));
			}
		});
	}
}

function attestationDeadline({
	periodEnd,
}: Pick<BillingLineItem, 'periodEnd'>): Date {
	return addMilliseconds(
		periodEnd,
		MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS
	);
}
