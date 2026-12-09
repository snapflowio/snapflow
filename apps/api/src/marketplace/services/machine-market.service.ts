/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Machine } from '../../machine/entities/machine.entity';
import { EscrowTermsService } from '../../settlement/services/chain/escrow-terms.service';
import {
	GPU_PRICE_CLASS_PREFIX,
	UNMET_DEMAND,
} from '../constants/marketplace.constants';
import {
	type MachineMarketDto,
	toMachineMarketRatesDto,
	toSuggestedRatesDto,
} from '../dto/machine-market.dto';
import { MachineCategory } from '../enums/machine-category.enum';
import { priceClassFillBasisPoints } from '../queries/price-class-fill.query';
import { priceClassRatePercentiles } from '../queries/price-class-market.query';
import { unmetMachineDemandRequests } from '../queries/unmet-demand.query';
import { demandAdjustmentBasisPoints } from '../utils/pricing/demand-price-hint.util';
import { requirePriceClass } from '../utils/pricing/price-class.util';

const ANY_GPU_PRICE_CLASS = `${GPU_PRICE_CLASS_PREFIX}${UNMET_DEMAND.ANY_GPU}`;

@Injectable()
export class MachineMarketService {
	constructor(private readonly escrowTerms: EscrowTermsService) {}

	async market(
		manager: EntityManager,
		machine: Pick<Machine, 'id' | 'category' | 'gpuType' | 'continent'>
	): Promise<MachineMarketDto> {
		const { priceClass, category } = requirePriceClass(machine);
		const demandClasses =
			category === MachineCategory.GPU
				? [priceClass, ANY_GPU_PRICE_CLASS]
				: [priceClass];
		const [percentiles, fillBasisPoints, unmetRequests] = await Promise.all([
			priceClassRatePercentiles(manager, priceClass, machine.id),
			priceClassFillBasisPoints(manager, category, machine.gpuType),
			unmetMachineDemandRequests(
				manager,
				demandClasses,
				machine.continent,
				UNMET_DEMAND.SUMMARY_DAYS
			),
		]);
		const rates = toMachineMarketRatesDto(percentiles);
		const adjustmentBasisPoints = demandAdjustmentBasisPoints(
			fillBasisPoints,
			unmetRequests
		);
		return {
			priceClass,
			comparableListings: percentiles?.listings ?? 0,
			fillBasisPoints,
			unmetRequests,
			markupBasisPoints: this.escrowTerms.platformMarkupBps,
			rates,
			suggestionAdjustmentBasisPoints: adjustmentBasisPoints,
			suggestedRates: toSuggestedRatesDto(rates, adjustmentBasisPoints),
		};
	}
}
