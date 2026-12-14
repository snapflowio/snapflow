/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import {
	billingBudgetQueryOptions,
	billingConfigQueryOptions,
	billingOverviewQueryOptions,
} from '#lib/api/billing/billing.ts';
import { voucherDelegationQueryOptions } from '#lib/api/settlement/delegation.ts';
import {
	autoTopUpsQueryOptions,
	escrowAccountQueryOptions,
} from '#lib/api/settlement/escrow.ts';
import { depositLimit } from '#lib/features/billing/lib/deposit-limit.ts';
import {
	fundingSetupComplete,
	fundingSetupSteps,
} from '#lib/features/billing/lib/funding-setup.ts';
import { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { EscrowPendingRows } from './escrow-pending-rows.svelte.ts';
import { FundingPayer, FundingSource } from './funding-source.svelte.ts';

export class BillingFunding {
	readonly #canManage: () => boolean;
	readonly overview = createQuery(() => billingOverviewQueryOptions());
	readonly account = createQuery(() => escrowAccountQueryOptions());
	readonly delegation = createQuery(() => voucherDelegationQueryOptions());
	readonly autoTopUps = createQuery(() => autoTopUpsQueryOptions());
	readonly budget = createQuery(() => billingBudgetQueryOptions());
	readonly config = createQuery(() => billingConfigQueryOptions());
	readonly wallet = new TeamWalletState();
	readonly connected = new ConnectedWallet();
	readonly source = new FundingSource(
		() => this.wallet,
		() => this.connected
	);
	readonly pending = new EscrowPendingRows(() => this.account.data);
	autoTopUpPayer = $state<FundingPayer>(FundingPayer.Connected);
	readonly minimumDeposit = $derived(
		this.config.data ? BigInt(this.config.data.minimumDepositMicroUsd) : null
	);
	readonly depositLimit = $derived(
		this.account.data ? depositLimit(this.account.data) : null
	);
	readonly steps = $derived(
		this.account.data
			? fundingSetupSteps(this.account.data, this.delegation.data)
			: null
	);
	readonly setupComplete = $derived(
		this.steps === null || fundingSetupComplete(this.steps)
	);
	readonly signing = $derived.by(
		() => this.#canManage() && this.source.canSign
	);

	constructor(canManage: () => boolean) {
		this.#canManage = canManage;
	}

	get canManage(): boolean {
		return this.#canManage();
	}
}
