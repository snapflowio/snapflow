/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { keysetRows } from '../../../common/utils/pagination/keyset-pages.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachinePriceCard } from '../../../marketplace/entities/machine-price-card.entity';
import { SettingsService } from '../../../settings/services/settings.service';
import { ChargeKind } from '../../../settlement/enums/channels/charge-kind.enum';
import { PaymentChannelService } from '../../../settlement/services/channels/payment-channel.service';
import { VolumeUsagePeriod } from '../../../usage/entities/volume-usage-period.entity';
import { billableWindow } from '../../../usage/utils/billable-window.util';
import { VOLUME_USAGE } from '../../constants/billing.constants';
import { BILLING_POLICY } from '../../constants/billing-policy.constants';
import { machineHealthGaps } from '../../queries/machine-health-gap.query';
import {
	type VolumeMeteringDrift,
	volumeMeteringDrift,
} from '../../queries/volume-metering.query';
import {
	volumePriceTerms,
	volumeRates,
	volumeUsageCharge,
} from '../../utils/volume-usage-charge.util';
import { BillingLineItemService } from '../line-item/billing-line-item.service';

const WINDOW_MILLISECONDS =
	BILLING_POLICY.accountingWindowMinutes * MILLISECONDS_PER_MINUTE;

@Injectable()
export class VolumeUsageMeteringService {
	private readonly logger = new Logger(VolumeUsageMeteringService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly billingLines: BillingLineItemService,
		private readonly channels: PaymentChannelService,
		private readonly settings: SettingsService
	) {}

	async meter(): Promise<void> {
		const pages = this.entityManager.fork();
		const observedAt = await databaseNow(pages);
		const windowStartedAt = new Date(
			Math.floor(observedAt.getTime() / WINDOW_MILLISECONDS) *
				WINDOW_MILLISECONDS
		);
		let failed = 0;
		for await (const volume of keysetRows({
			limit: VOLUME_USAGE.BATCH_SIZE,
			load: (after: string | null, limit) =>
				volumeMeteringDrift(pages, windowStartedAt, after, limit),
			keyOf: ({ volumeId }) => volumeId,
		})) {
			try {
				await this.apply(volume, volume.changed ? observedAt : windowStartedAt);
			} catch (error) {
				failed += 1;
				this.logger.error(`Error metering volume ${volume.volumeId}`, error);
			}
		}
		if (failed > 0) {
			throw new Error(
				`${failed} volumes could not be metered; they are retried on the next run`
			);
		}
	}

	private async apply(
		{ volumeId, openPeriodId, metered, payeeCurrent }: VolumeMeteringDrift,
		at: Date
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const open =
				openPeriodId &&
				(await manager.findOneOrFail(
					VolumeUsagePeriod,
					{ id: openPeriodId, endAt: null },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				));
			if (open) await this.close(manager, open, at);
			const paymentChannelChargeId =
				metered &&
				(open && payeeCurrent
					? open.paymentChannelChargeId
					: (
							await this.channels.recordCharge(manager, {
								kind: ChargeKind.VOLUME,
								volumeId,
								parties: metered,
								at,
							})
						)?.id);
			if (open && open.paymentChannelChargeId !== paymentChannelChargeId) {
				await this.channels.endCharge(
					manager,
					{ id: open.paymentChannelChargeId },
					at
				);
			}
			if (!metered || !paymentChannelChargeId) return;
			const card = await manager.findOneOrFail(MachinePriceCard, {
				id: metered.priceCardId,
			});
			manager.create(VolumeUsagePeriod, {
				...metered,
				...volumeRates(
					card,
					(await this.settings.get()).platformFeeBasisPoints
				),
				id: randomUUID(),
				volumeId,
				paymentChannelChargeId,
				startAt: at,
			});
		});
	}

	private async close(
		manager: EntityManager,
		period: VolumeUsagePeriod,
		at: Date
	): Promise<void> {
		const machine = await manager.findOneOrFail(
			Machine,
			{ id: period.machineId },
			{ fields: ['lastHealthyAt'] }
		);
		const { endAt, durationMillis } = billableWindow(
			{ startAt: period.startAt, endAt: at, minimumMillis: 0 },
			machine.lastHealthyAt,
			await machineHealthGaps(manager, period.machineId, period.startAt, at)
		);
		const charge = volumeUsageCharge(
			volumePriceTerms(period),
			period.sizeGiB,
			durationMillis
		);
		if (charge.price.priceMicroUsd.isZero()) {
			manager.remove(period);
		} else {
			const closed = Object.assign(period, { endAt, nextReconcileAt: endAt });
			await this.billingLines.projectVolume(manager, closed, charge);
		}
		await manager.flush();
	}
}
