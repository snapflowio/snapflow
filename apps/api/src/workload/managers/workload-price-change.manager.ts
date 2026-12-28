/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import {
	priceShape,
	recordedPriceTerms,
	repricedHourlyPrice,
} from '../../billing/utils/placement-pricing.util';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { addDays, addMilliseconds } from '../../common/utils/time.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { lockRowsForNoKeyUpdate } from '../../infra/database/utils/row-lock.util';
import { PRICE_LOCK_DAYS } from '../../marketplace/constants/pricing.constants';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { MachinePriceCard } from '../../marketplace/entities/machine-price-card.entity';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { runningHourlyPrice } from '../../marketplace/utils/pricing/pricing.util';
import { shapeFits } from '../../marketplace/utils/pricing/slice-pricing.util';
import {
	enqueueSandboxPriceIncreaseNotice,
	enqueueWorkloadStoppedNotice,
} from '../../notification/utils/workload-notice-outbox.util';
import { WorkloadPlacementControlService } from '../../placement/services/workload-placement-control.service';
import { SettingsService } from '../../settings/services/settings.service';
import { UsagePeriodService } from '../../usage/services/usage-period.service';
import { WorkloadEvents } from '../constants/workload-events.constants';
import {
	WORKLOAD_PRICE_BATCH_SIZE,
	WORKLOAD_PRICE_JOB,
} from '../constants/workload-placement.constants';
import {
	GRACEFUL_STOP,
	STOP_CAUSE_REASON,
} from '../constants/workload-stop.constants';
import { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import { WorkloadStopCause } from '../enums/workload-stop-cause.enum';
import { WorkloadPriceIncreaseScheduledEvent } from '../events/workload-price-increase-scheduled.event';
import { WorkloadStoppedEvent } from '../events/workload-stopped.event';
import { WorkloadConflictException } from '../exceptions/workload-conflict.exception';
import { CHANGED_PRICES_SQL } from '../queries/workload-price-change.query';
import { WorkloadRepository } from '../repositories/workload.repository';
import { pageAfterCursor } from '../utils/keyset-batch.util';
import {
	hasNewerCard,
	PriceChangeAction,
	priceChangeAction,
	repriceRetryDelayMilliseconds,
} from '../utils/price-change.util';

interface PriceReview {
	placementPrice: PlacementPrice;
	workload: Workload;
	nextCard: MachinePriceCard;
	current: MicroUsd;
	next: MicroUsd;
	announced: MicroUsd | null;
	fits: boolean;
}

@Injectable()
export class WorkloadPriceChangeManager {
	private readonly logger = new Logger(WorkloadPriceChangeManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly workloadRepository: WorkloadRepository,
		private readonly placementControl: WorkloadPlacementControlService,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly settings: SettingsService,
		private readonly usagePeriods: UsagePeriodService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async applyPriceChanges(): Promise<void> {
		const changed = await pageAfterCursor(
			this.redis,
			WORKLOAD_PRICE_JOB.PRICE_CHANGE,
			WORKLOAD_PRICE_BATCH_SIZE,
			(after) =>
				this.entityManager.execute<Pick<Workload, 'id'>[]>(CHANGED_PRICES_SQL, [
					WorkloadState.STARTED,
					WorkloadState.STARTED,
					WorkloadDesiredState.STARTED,
					after,
					after,
					WORKLOAD_PRICE_BATCH_SIZE,
				])
		);
		await settleSequentially(changed, ({ id }) =>
			this.review(id).catch((error: unknown) => this.failed(id, error))
		);
	}

	async applyBeforeStart(workloadId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const placementPrice = await manager.findOne(PlacementPrice, {
			workloadId,
			endedAt: null,
		});
		if (!placementPrice) return;
		const listing = await manager.findOne(MachineListing, {
			machineId: placementPrice.machineId,
		});
		if (
			listing &&
			hasNewerCard(placementPrice.priceCardId, listing.currentPriceCardId)
		) {
			await this.review(placementPrice.id);
		}
	}

	private async review(placementPriceId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const review = await this.load(manager, placementPriceId);
			if (review) await this.apply(manager, review);
		});
	}

	private async apply(
		manager: EntityManager,
		review: PriceReview
	): Promise<void> {
		const { placementPrice, workload, nextCard } = review;
		const now = await databaseNow(manager);
		const action = priceChangeAction({
			running: workload.state === WorkloadState.STARTED,
			fits: review.fits,
			current: review.current,
			next: review.next,
			announced: review.announced,
			increaseDue:
				placementPrice.priceIncreaseAt !== null &&
				placementPrice.priceIncreaseAt <= now,
			maximum: MicroUsd.parseNullable(workload.maxHourlyPriceMicroUsd),
		});
		switch (action) {
			case PriceChangeAction.REPRICE:
				await this.placementControl.repricePlacement(
					manager,
					workload,
					placementPrice
				);
				await this.usagePeriods.splitAtReprice(manager, workload);
				return;
			case PriceChangeAction.ANNOUNCE:
				return this.announce(manager, review, now);
			case PriceChangeAction.WAIT:
				if (
					review.fits &&
					placementPrice.priceIncreaseCardId !== null &&
					placementPrice.priceIncreaseCardId !== nextCard.id
				) {
					placementPrice.priceIncreaseCardId = nextCard.id;
					await manager.flush();
				}
				return;
			case PriceChangeAction.STOP_ABOVE_MAXIMUM:
				await this.stop(review, WorkloadStopCause.PRICE_ABOVE_MAXIMUM);
				return;
			case PriceChangeAction.STOP_UNFIT:
				await this.stop(review, WorkloadStopCause.HOST_TERMS);
				return;
		}
	}

	private async announce(
		manager: EntityManager,
		review: PriceReview,
		now: Date
	): Promise<void> {
		const { placementPrice } = review;
		const priceIncreaseAt = addDays(now, PRICE_LOCK_DAYS);
		placementPrice.priceIncreaseAt = priceIncreaseAt;
		placementPrice.priceIncreaseCardId = review.nextCard.id;
		await manager.flush();
		await enqueueSandboxPriceIncreaseNotice(
			manager,
			new WorkloadPriceIncreaseScheduledEvent(
				review.workload,
				placementPrice.id,
				priceIncreaseAt,
				review.current,
				review.next
			)
		);
	}

	private async load(
		manager: EntityManager,
		placementPriceId: string
	): Promise<PriceReview | null> {
		const open = { id: placementPriceId, endedAt: null };
		const planned = await manager.findOne(PlacementPrice, open, {
			fields: ['workloadId'],
			disableIdentityMap: true,
		});
		if (!planned) return null;
		const [workload] = await lockRowsForNoKeyUpdate(manager, Workload, [
			planned.workloadId,
		]);
		const placementPrice = await manager.findOne(PlacementPrice, open, {
			lockMode: LockMode.PESSIMISTIC_WRITE,
		});
		if (!workload || !placementPrice) return null;
		const listing = await manager.findOneOrFail(MachineListing, {
			machineId: placementPrice.machineId,
		});
		if (!listing.currentPriceCardId) return null;
		const [currentCard, nextCard, announcedCard] = await Promise.all([
			manager.findOneOrFail(MachinePriceCard, {
				id: placementPrice.priceCardId,
			}),
			manager.findOneOrFail(MachinePriceCard, {
				id: listing.currentPriceCardId,
			}),
			placementPrice.priceIncreaseCardId
				? manager.findOneOrFail(MachinePriceCard, {
						id: placementPrice.priceIncreaseCardId,
					})
				: null,
		]);
		const shape = priceShape(placementPrice);
		const current = runningHourlyPrice(
			recordedPriceTerms(placementPrice, currentCard),
			shape
		).priceMicroUsd;
		const base = { placementPrice, workload, nextCard, current };
		if (!placementPrice.wholeMachine && !shapeFits(nextCard, shape)) {
			return { ...base, next: current, announced: null, fits: false };
		}
		const fees = await this.settings.get();
		return {
			...base,
			next: repricedHourlyPrice(placementPrice, nextCard, fees),
			announced: announcedCard
				? repricedHourlyPrice(placementPrice, announcedCard, fees)
				: null,
			fits: true,
		};
	}

	private async failed(
		placementPriceId: string,
		error: unknown
	): Promise<void> {
		this.logger.error(
			`Could not reprice placement price ${placementPriceId}`,
			error
		);
		await this.entityManager.fork().transactional(async (manager) => {
			const placementPrice = await manager.findOne(PlacementPrice, {
				id: placementPriceId,
				endedAt: null,
			});
			if (!placementPrice) return;
			placementPrice.repriceAttempts += 1;
			placementPrice.repriceRetryAt = addMilliseconds(
				await databaseNow(manager),
				repriceRetryDelayMilliseconds(placementPrice.repriceAttempts)
			);
		});
	}

	private async stop(
		{ workload, placementPrice }: PriceReview,
		cause: WorkloadStopCause
	): Promise<void> {
		try {
			const updated = await this.workloadRepository.updateWhere(workload.id, {
				updateData: {
					pending: true,
					desiredState: WorkloadDesiredState.STOPPED,
					stopRequest: { ...GRACEFUL_STOP, cause },
				},
				whereCondition: { pending: false, state: WorkloadState.STARTED },
				assertLocked: (manager) =>
					enqueueWorkloadStoppedNotice(manager, {
						workload,
						occurrence: placementPrice.id,
						cause,
					}),
			});
			this.logger.warn(
				`Stopping workload ${workload.id}: ${STOP_CAUSE_REASON[cause]}`
			);
			this.committedEvents.publish(
				WorkloadEvents.STOPPED,
				new WorkloadStoppedEvent(updated)
			);
		} catch (error) {
			if (!(error instanceof WorkloadConflictException)) throw error;
		}
	}
}
