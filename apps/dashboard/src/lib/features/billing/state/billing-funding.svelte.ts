/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AutoTopUp } from '@snapflow/api-client';
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { createQuery } from '@tanstack/svelte-query';
import {
	billingBudgetQueryOptions,
	billingConfigQueryOptions,
	billingOverviewQueryOptions,
} from '#lib/api/billing/billing.ts';
import { billingProfileQueryOptions } from '#lib/api/billing/receipts.ts';
import { voucherDelegationQueryOptions } from '#lib/api/settlement/delegation.ts';
import {
	autoTopUpsQueryOptions,
	escrowAccountQueryOptions,
} from '#lib/api/settlement/escrow.ts';
import { depositLimit } from '#lib/features/billing/lib/funding/deposit-limit.ts';
import { fundingReturn } from '#lib/features/billing/lib/funding/funding-return.ts';
import {
	fundingSetupComplete,
	fundingSetupSteps,
} from '#lib/features/billing/lib/funding/funding-setup.ts';
import { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { EscrowPendingRows } from './escrow-pending-rows.svelte.ts';
import { FundingSource } from './funding-source.svelte.ts';

export interface AutoTopUpTarget {
	autoTopUp: AutoTopUp;
	resume: boolean;
}

export class BillingFunding {
	readonly #canManage: () => boolean;
	readonly overview = createQuery(() => billingOverviewQueryOptions());
	readonly account = createQuery(() => escrowAccountQueryOptions());
	readonly delegation = createQuery(() => voucherDelegationQueryOptions());
	readonly autoTopUps = createQuery(() => autoTopUpsQueryOptions());
	readonly budget = createQuery(() => billingBudgetQueryOptions());
	readonly config = createQuery(() => billingConfigQueryOptions());
	readonly profile = createQuery(() => billingProfileQueryOptions());
	readonly wallet = new TeamWalletState();
	readonly connected = new ConnectedWallet();
	readonly source = new FundingSource(
		() => this.wallet,
		() => this.connected
	);
	readonly pending = new EscrowPendingRows(() => this.account.data);
	autoTopUpTarget = $state.raw<AutoTopUpTarget | null>(null);
	readonly minimumDeposit = $derived(
		this.config.data ? BigInt(this.config.data.minimumDepositMicroUsd) : null
	);
	readonly fundingReturn = $derived(fundingReturn(this.overview.data?.funding));
	readonly suggestedDeposit = $derived.by(() => {
		const deposit = this.fundingReturn?.depositMicroUsd ?? 0n;
		if (deposit === 0n) return null;
		const minimum = this.minimumDeposit;
		return minimum !== null && deposit < minimum ? minimum : deposit;
	});
	readonly depositLimit = $derived(
		this.account.data ? depositLimit(this.account.data) : null
	);
	readonly steps = $derived(
		this.account.data
			? fundingSetupSteps(
					this.account.data,
					this.delegation.data,
					this.profile.data
				)
			: null
	);
	readonly setupComplete = $derived(
		this.steps === null || fundingSetupComplete(this.steps)
	);
	readonly signing = $derived.by(
		() => this.#canManage() && this.source.canSign
	);

	readonly signReason: string | null = $derived.by(() =>
		this.signing ? null : this.source.hintFor(this.canManage)
	);
	readonly asksPermissionNext = $derived.by(
		() => this.signing && this.delegation.data?.delegatedSigner === null
	);

	constructor(canManage: () => boolean) {
		this.#canManage = canManage;
	}

	get canManage(): boolean {
		return this.#canManage();
	}

	ready = (dialog: FundingDialog): boolean => {
		if (!this.canManage) return false;
		switch (dialog) {
			case FundingDialog.Deposit:
			case FundingDialog.Withdraw:
				return this.account.data !== undefined;
			case FundingDialog.AutomaticPayments:
				return (
					this.signing &&
					this.delegation.data !== undefined &&
					this.account.data !== undefined
				);
			case FundingDialog.AutoTopUp:
				return (
					this.autoTopUps.data !== undefined && this.account.data !== undefined
				);
			case FundingDialog.SpendLimits:
				return this.budget.data !== undefined;
		}
	};
}
