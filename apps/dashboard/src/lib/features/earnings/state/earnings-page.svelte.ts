/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	HostTaxStatus,
	PayoutReadiness,
	PostingHeldReason,
	SettlementParty,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { recentEscrowEventsQueryOptions } from '#lib/api/settlement/escrow.ts';
import {
	hostEarningsQueryOptions,
	hostReductionsQueryOptions,
} from '#lib/api/settlement/host-earnings.ts';
import { withdrawHostEarningsMutationOptions } from '#lib/api/settlement/host-withdrawals.ts';
import { unlinkPaymentWalletMutationOptions } from '#lib/api/settlement/wallets.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	openEarningsWithdrawal,
	openPayoutWalletChange,
	openStatementExport,
} from '#lib/features/earnings/lib/earnings-dialogs.ts';
import {
	type EarningsView,
	earningsSearchSchema,
} from '#lib/features/earnings/lib/earnings-params.ts';
import { machineNameLookup } from '#lib/features/earnings/lib/machine-names.ts';
import {
	PAYOUT_PIN_EVENT_KINDS,
	PAYOUT_PIN_EVENTS_LIMIT,
	type PayoutChange,
	pendingPayoutChanges,
} from '#lib/features/earnings/lib/payout-changes.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { hasMicroUsd } from '#lib/utils/usd.ts';

export const MANAGE_PAYOUTS_REASON = 'Ask a member who manages payouts';

const UNLINK_FAILED = 'Could not unlink the payout wallet';

export class EarningsPage {
	readonly #params = new SearchParams(earningsSearchSchema);
	readonly payout = new HostPayoutReadiness();
	readonly summary = createQuery(() => hostEarningsQueryOptions());
	readonly reductions = createQuery(() => hostReductionsQueryOptions());
	readonly #machines = createQuery(() => allMachinesQueryOptions());
	readonly #pinEvents = createQuery(() =>
		recentEscrowEventsQueryOptions({
			limit: PAYOUT_PIN_EVENTS_LIMIT,
			role: SettlementParty.Host,
			kind: [...PAYOUT_PIN_EVENT_KINDS],
		})
	);
	readonly #unlink = createMutation(() =>
		quietMutation(unlinkPaymentWalletMutationOptions())
	);
	readonly #withdraw = createMutation(() =>
		withdrawHostEarningsMutationOptions()
	);

	readonly view: EarningsView = $derived(this.#params.current.view);
	readonly machineFilter: string | null = $derived(
		this.#params.current.machine
	);
	readonly canManage = $derived(this.payout.canManage);
	readonly manageReason = $derived(
		this.canManage ? undefined : MANAGE_PAYOUTS_REASON
	);
	readonly wallet = $derived(this.payout.wallet);
	readonly machineName = $derived(machineNameLookup(this.#machines.data));
	readonly payoutChanges: PayoutChange[] = $derived(
		pendingPayoutChanges(
			this.#pinEvents.data?.items ?? [],
			this.wallet?.address,
			minuteClock.now
		)
	);
	readonly legalReview = $derived(
		this.summary.data?.heldReasons.some(
			(held) => held.reason === PostingHeldReason.SanctionsCase
		) ?? false
	);
	readonly showBlocked = $derived(
		this.legalReview || hasMicroUsd(this.summary.data?.blockedMicroUsd)
	);
	readonly taxFormNeeded = $derived(
		this.summary.data?.taxStatus === HostTaxStatus.FormRequired ||
			this.summary.data?.payoutReadiness === PayoutReadiness.TaxFormRequired
	);
	readonly firstRun = $derived.by(() => {
		const summary = this.summary.data;
		return (
			this.payout.query.data !== undefined &&
			this.wallet === undefined &&
			(summary === undefined ||
				!(
					hasMicroUsd(summary.accruedUnpostedMicroUsd) ||
					hasMicroUsd(summary.unsignedMicroUsd) ||
					hasMicroUsd(summary.lockedMicroUsd) ||
					hasMicroUsd(summary.availableMicroUsd)
				))
		);
	});

	setView = (view: EarningsView): void => {
		void this.#params.update({ view });
	};

	clearMachineFilter = (): void => {
		void this.#params.update({ machine: null });
	};

	openWalletChange = (): void => {
		if (!this.canManage) return;
		openPayoutWalletChange(() => this.wallet, this.#requestUnlink);
	};

	openExport = (): void => {
		openStatementExport((machineId) => this.machineName(machineId));
	};

	openWithdraw = (): void => {
		const summary = this.summary.data;
		const wallet = this.wallet;
		if (!(this.canManage && summary && wallet)) return;
		openEarningsWithdrawal({
			summary,
			walletAddress: wallet.address,
			onWithdraw: () => this.#withdraw.mutateAsync({}),
		});
	};

	#requestUnlink = (): Promise<boolean> => {
		const wallet = this.wallet;
		if (!wallet) return Promise.resolve(false);
		return confirm({
			title: 'Unlink payout wallet',
			text: [
				{ text: shortAddress(wallet.address), bold: true },
				' stops receiving payouts. ',
				{ text: 'Listed machines stop taking rentals.', error: true },
			],
			confirmLabel: 'Unlink payout wallet',
			cancelLabel: 'Keep wallet',
			tone: ConfirmTone.Danger,
			action: () => this.#unlink.mutateAsync(),
			failure: UNLINK_FAILED,
		});
	};
}
