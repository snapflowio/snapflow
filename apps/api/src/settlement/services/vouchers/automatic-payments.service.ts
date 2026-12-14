/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { VoucherLimit } from '../../enums/voucher-limit.enum';
import { AutomaticPaymentsRequiredException } from '../../exceptions/automatic-payments-required.exception';
import { committedHourlySpend } from '../../queries/committed-hourly-spend.query';
import { teamWalletAddress } from '../../queries/team-wallet-owners.query';
import type { AutomaticPaymentsGap } from '../../types/automatic-payments.types';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { VoucherSignerScopeService } from './voucher-signer-scope.service';

@Injectable()
export class AutomaticPaymentsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService,
		private readonly scopes: VoucherSignerScopeService
	) {}

	async gap(
		manager: EntityManager,
		organizationId: string
	): Promise<AutomaticPaymentsGap | null> {
		const customerAddress = await teamWalletAddress(
			manager,
			configuredEscrow(this.config),
			organizationId
		);
		if (!customerAddress) return null;
		const hourlySpendMicroUsd = await committedHourlySpend(
			manager,
			organizationId
		);
		const signer = await this.scopes.forAdmission(manager, {
			customerAddress,
			at: await this.chainClock.now(),
			hourlySpendMicroUsd,
		});
		if (!signer) return null;
		return {
			limit: signer.limit,
			hourlyCapMicroUsd: signer.hourlyCapMicroUsd,
			spendCapMicroUsd: signer.grant ? microUsd(signer.grant.spendCap) : null,
			hourlySpendMicroUsd,
			expiresAt:
				signer.limit === VoucherLimit.SIGNER_EXPIRED
					? (signer.grant?.expiresAt ?? null)
					: null,
		};
	}

	async assertSignable(organizationId: string): Promise<void> {
		const gap = await this.gap(this.entityManager.fork(), organizationId);
		if (gap) throw new AutomaticPaymentsRequiredException(gap);
	}
}
