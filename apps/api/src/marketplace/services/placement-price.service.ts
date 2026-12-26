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
import type { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import {
	placementRates,
	recordedPriceTerms,
	repricedHourlyPrice,
} from '../../billing/utils/placement-pricing.util';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { ResourceShape } from '../../common/values/resource-shape.value';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { SettingsService } from '../../settings/services/settings.service';
import { ChargeKind } from '../../settlement/enums/channels/charge-kind.enum';
import { PaymentChannelService } from '../../settlement/services/channels/payment-channel.service';
import {
	type SandboxPriceDto,
	toSandboxPriceDto,
} from '../dto/sandbox-price.dto';
import { MachineListing } from '../entities/machine-listing.entity';
import { MachinePriceCard } from '../entities/machine-price-card.entity';
import { PlacementPrice } from '../entities/placement-price.entity';
import { MarketplaceErrorCode } from '../enums/marketplace-error-code.enum';
import { PriceEndReason } from '../enums/price-end-reason.enum';
import { PriceTermsUnavailableError } from '../exceptions/price-terms-unavailable.exception';
import type { OpenPlacementPriceInput } from '../types/machine.types';
import {
	openingPriceTerms,
	type PriceTermsResult,
	repricedPriceTerms,
} from '../utils/placement-price.util';
import {
	runningHourlyPrice,
	stoppedHourlyPrice,
} from '../utils/pricing/pricing.util';

type PriceTemplate = Pick<
	PlacementPrice,
	| 'workloadId'
	| 'placementId'
	| 'customerOrganizationId'
	| 'hostOrganizationId'
	| 'machineId'
	| 'placementKind'
	| 'maxHourlyPriceMicroUsd'
	| 'cpu'
	| 'cpuClass'
	| 'memoryGib'
	| 'diskGib'
	| 'gpu'
	| 'wholeMachine'
	| 'interruptible'
>;

type TermsPolicy = (listing: MachineListing) => PriceTermsResult;

@Injectable()
export class PlacementPriceService {
	constructor(
		private readonly settings: SettingsService,
		private readonly paymentChannels: PaymentChannelService
	) {}

	async open(
		manager: EntityManager,
		input: OpenPlacementPriceInput
	): Promise<PlacementPrice> {
		const { workload: sandbox, placement, machine } = input;
		return this.start(
			manager,
			{
				workloadId: sandbox.id,
				placementId: placement.id,
				customerOrganizationId: sandbox.organizationId,
				hostOrganizationId: machine.organizationId,
				machineId: machine.id,
				placementKind: sandbox.placementKind,
				maxHourlyPriceMicroUsd: sandbox.maxHourlyPriceMicroUsd,
				cpu: sandbox.cpu,
				cpuClass: sandbox.cpuClass,
				memoryGib: sandbox.mem,
				diskGib: sandbox.disk,
				gpu: sandbox.gpu,
				wholeMachine: sandbox.placementWholeMachine,
				interruptible: sandbox.placementInterruptible,
			},
			openingPriceTerms
		);
	}

	async end(
		manager: EntityManager,
		placementPriceId: string,
		reason: PriceEndReason
	): Promise<PlacementPrice> {
		const placementPrice = await manager.findOne(
			PlacementPrice,
			{ id: placementPriceId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!placementPrice) {
			throw new NotFoundException({
				code: MarketplaceErrorCode.PRICE_NOT_FOUND,
				message: 'Placement price not found',
			});
		}
		if (placementPrice.endedAt !== null) {
			throw new ConflictException({
				code: MarketplaceErrorCode.PRICE_NOT_OPEN,
				message: 'The placement price has already ended',
			});
		}
		placementPrice.endedAt = await databaseNow(manager);
		placementPrice.endReason = reason;
		await manager.flush();
		await this.paymentChannels.endCharge(
			manager,
			{ placementPriceId: placementPrice.id },
			placementPrice.endedAt
		);
		return placementPrice;
	}

	async reprice(
		manager: EntityManager,
		placementPriceId: string
	): Promise<PlacementPrice> {
		const ended = await this.end(
			manager,
			placementPriceId,
			PriceEndReason.REPRICED
		);
		return this.start(manager, ended, repricedPriceTerms);
	}

	current(
		manager: EntityManager,
		workloadId: string
	): Promise<PlacementPrice | null> {
		return manager.findOne(PlacementPrice, { workloadId, endedAt: null });
	}

	async describe(
		manager: EntityManager,
		placementPrice: PlacementPrice
	): Promise<SandboxPriceDto> {
		const shape = ResourceShape.fromColumns(placementPrice);
		const terms = recordedPriceTerms(
			placementPrice,
			await this.priceCard(manager, placementPrice.priceCardId)
		);
		return toSandboxPriceDto(placementPrice, {
			hourly: runningHourlyPrice(terms, shape),
			stopped: stoppedHourlyPrice(terms, shape),
			diskGibMonthMicroUsd: terms.price.diskGibMonthMicroUsd,
			increasedHourlyPrice: await this.increasedHourlyPrice(
				manager,
				placementPrice
			),
		});
	}

	private async increasedHourlyPrice(
		manager: EntityManager,
		placementPrice: PlacementPrice
	): Promise<MicroUsd | null> {
		if (placementPrice.priceIncreaseCardId === null) return null;
		const card = await manager.findOneOrFail(MachinePriceCard, {
			id: placementPrice.priceIncreaseCardId,
		});
		return repricedHourlyPrice(placementPrice, card, await this.settings.get());
	}

	private priceCard(
		manager: EntityManager,
		priceCardId: string
	): Promise<MachinePriceCard> {
		return manager.findOneOrFail(MachinePriceCard, { id: priceCardId });
	}

	private async start(
		manager: EntityManager,
		template: PriceTemplate,
		policy: TermsPolicy
	): Promise<PlacementPrice> {
		const listing = await manager.findOneOrFail(
			MachineListing,
			{ machineId: template.machineId },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		const result = policy(listing);
		if (result.terms === null) {
			throw new PriceTermsUnavailableError(
				template.machineId,
				result.unavailableReason
			);
		}
		const startedAt = await databaseNow(manager);
		const placementPrice = new PlacementPrice();
		placementPrice.id = randomUUID();
		placementPrice.workloadId = template.workloadId;
		placementPrice.placementId = template.placementId;
		placementPrice.customerOrganizationId = template.customerOrganizationId;
		placementPrice.hostOrganizationId = template.hostOrganizationId;
		placementPrice.machineId = template.machineId;
		placementPrice.priceCardId = result.terms.priceCardId;
		Object.assign(
			placementPrice,
			placementRates(
				await this.priceCard(manager, result.terms.priceCardId),
				await this.settings.get(),
				template.gpu
			)
		);
		placementPrice.placementKind = template.placementKind;
		placementPrice.maxHourlyPriceMicroUsd = template.maxHourlyPriceMicroUsd;
		placementPrice.cpu = template.cpu;
		placementPrice.cpuClass = template.cpuClass;
		placementPrice.memoryGib = template.memoryGib;
		placementPrice.diskGib = template.diskGib;
		placementPrice.gpu = template.gpu;
		placementPrice.wholeMachine = template.wholeMachine;
		placementPrice.interruptible = template.interruptible;
		placementPrice.startedAt = startedAt;
		placementPrice.priceIncreaseAt = null;
		placementPrice.priceIncreaseCardId = null;
		manager.persist(placementPrice);
		await manager.flush();
		await this.paymentChannels.recordCharge(manager, {
			kind: ChargeKind.COMPUTE,
			placementPrice,
		});
		return placementPrice;
	}
}
