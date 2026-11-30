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
import { MachineMarketDto } from '../dto/machine-market.dto';
import { priceClassRatePercentiles } from '../queries/price-class-market.query';
import { requirePriceClass } from '../utils/pricing/price-class.util';

@Injectable()
export class MachineMarketService {
	constructor(private readonly escrowTerms: EscrowTermsService) {}

	async market(
		manager: EntityManager,
		machine: Pick<Machine, 'id' | 'category' | 'gpuType'>
	): Promise<MachineMarketDto> {
		const { priceClass } = requirePriceClass(machine);
		const percentiles = await priceClassRatePercentiles(
			manager,
			priceClass,
			machine.id
		);
		return {
			priceClass,
			comparableListings: percentiles?.listings ?? 0,
			markupBasisPoints: this.escrowTerms.platformMarkupBps,
			rates: MachineMarketDto.ratesFrom(percentiles),
		};
	}
}
