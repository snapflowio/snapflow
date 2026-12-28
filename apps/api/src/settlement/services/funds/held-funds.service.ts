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
import { customerCreditBalances } from '../../../billing/queries/ledger-balance.query';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { HELD_FUND, type HeldFund } from '../../constants/held-funds.constants';
import { escrowFunding } from '../../queries/funds/escrow-funding.query';
import {
	customerBillingUnsettled,
	customerRefundPending,
	hostFundsHeld,
	hostPayoutPinned,
	refundableCreditGranted,
} from '../../queries/funds/held-funds.query';
import { hasOpenSanctionsCase } from '../../queries/sanctions/open-sanctions-case.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { SafeWalletChainService } from '../wallets/safe-wallet-chain.service';

export interface OrganizationFunds {
	held: HeldFund[];
	customerFunds: MicroUsd;
	forfeitableCredit: MicroUsd;
}

@Injectable()
export class HeldFundsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService,
		private readonly walletChain: SafeWalletChainService
	) {}

	async organization(organizationId: string): Promise<HeldFund[]> {
		return (await this.funds(organizationId)).held;
	}

	async funds(organizationId: string): Promise<OrganizationFunds> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const payouts = configuredPayouts(this.config);
		const [
			funding,
			hostFunds,
			payoutPinned,
			billingUnsettled,
			refundPending,
			sanctionsCaseOpen,
			credits,
			refundableCredit,
			walletUsdc,
		] = await Promise.all([
			this.chainClock
				.now()
				.then((now) => escrowFunding(manager, escrow, organizationId, now)),
			hostFundsHeld(manager, payouts, organizationId),
			hostPayoutPinned(manager, payouts, organizationId),
			customerBillingUnsettled(manager, escrow, organizationId),
			customerRefundPending(manager, organizationId),
			hasOpenSanctionsCase(manager, organizationId),
			customerCreditBalances(manager, [organizationId]),
			refundableCreditGranted(manager, organizationId),
			this.teamWalletUsdc(manager, organizationId),
		]);
		const held: HeldFund[] = [];
		const escrowBalance = funding.freeMicroUsd.add(
			funding.pendingWithdrawalMicroUsd
		);
		if (escrowBalance.isPositive()) held.push(HELD_FUND.ESCROW_BALANCE);
		if (funding.walletAddress !== null && !funding.walletReady) {
			held.push(HELD_FUND.ACCOUNT_SUSPENDED);
		}
		const channelsOpen =
			billingUnsettled || funding.outstandingMicroUsd.isPositive();
		if (channelsOpen) held.push(HELD_FUND.OPEN_PAYMENT_CHANNELS);
		const unspentCredit = channelsOpen
			? MicroUsd.ZERO
			: (credits.get(organizationId) ?? MicroUsd.ZERO)
					.subtract(escrowBalance)
					.nonnegative();
		const owedCredit = unspentCredit.min(refundableCredit);
		if (owedCredit.isPositive()) held.push(HELD_FUND.LEDGER_CREDIT);
		if (hostFunds) {
			held.push(
				payoutPinned
					? HELD_FUND.HOST_EARNINGS
					: HELD_FUND.HOST_EARNINGS_UNPINNED
			);
		}
		if (refundPending) held.push(HELD_FUND.REFUND_PENDING);
		if (sanctionsCaseOpen) held.push(HELD_FUND.SANCTIONS_CASE_OPEN);
		if (walletUsdc > 0n) held.push(HELD_FUND.WALLET_USDC);
		return {
			held,
			customerFunds: escrowBalance.add(MicroUsd.of(walletUsdc)),
			forfeitableCredit: unspentCredit.subtract(owedCredit),
		};
	}

	private async teamWalletUsdc(
		manager: EntityManager,
		organizationId: string
	): Promise<bigint> {
		const address = await teamWalletAddress(
			manager,
			configuredEscrow(this.config),
			organizationId
		);
		return address ? this.walletChain.usdcBalance(address) : 0n;
	}
}
