/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { watch } from 'runed';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AddFundsModal from '#lib/features/billing/components/funding/add-funds-modal.svelte';
import AutoTopUpModal from '#lib/features/billing/components/funding/auto-top-up-modal.svelte';
import AutomaticPaymentsModal from '#lib/features/billing/components/funding/automatic-payments-modal.svelte';
import WithdrawModal from '#lib/features/billing/components/funding/withdraw-modal.svelte';
import SpendLimitsModal from '#lib/features/billing/components/overview/spend-limits-modal.svelte';
import { PendingWithdrawalState } from '#lib/features/billing/lib/escrow/pending-escrow.ts';
import {
	requestedFundingDialog,
	withoutFundingDialog,
} from '#lib/features/billing/lib/funding/funding-dialog-link.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import { goto } from '$app/navigation';
import { page } from '$app/state';

const CLEAR_REQUEST_NAVIGATION = { replace: true, reset: false } as const;

export class BillingDialogs {
	readonly #funding: BillingFunding;

	constructor(funding: BillingFunding) {
		this.#funding = funding;
		watch(
			() => {
				const requested = requestedFundingDialog(page.url);
				return requested && funding.ready(requested) ? requested : null;
			},
			(requested) => {
				if (!requested) return;
				this.show(requested);
				void goto(withoutFundingDialog(page.url), CLEAR_REQUEST_NAVIGATION);
			}
		);
	}

	show = (dialog: FundingDialog): void => {
		const funding = this.#funding;
		if (!funding.ready(dialog)) return;
		switch (dialog) {
			case FundingDialog.Deposit:
				void modals.open(AddFundsModal, { funding });
				return;
			case FundingDialog.Withdraw: {
				const account = funding.account.data;
				if (!account) return;
				void modals.open(WithdrawModal, {
					account: () => funding.account.data ?? account,
					source: funding.source,
					requesting: () =>
						funding.pending.rows.some(
							(row) =>
								row.kind === 'withdrawal' &&
								row.state === PendingWithdrawalState.Requesting
						),
				});
				return;
			}
			case FundingDialog.SpendLimits: {
				const budget = funding.budget.data;
				if (!budget) return;
				void modals.open(SpendLimitsModal, {
					budget: () => funding.budget.data ?? budget,
				});
				return;
			}
			case FundingDialog.AutoTopUp: {
				const autoTopUps = funding.autoTopUps.data;
				if (!autoTopUps) return;
				void modals.open(AutoTopUpModal, {
					funding,
					autoTopUps: () => funding.autoTopUps.data ?? autoTopUps,
				});
				return;
			}
			case FundingDialog.AutomaticPayments: {
				const delegation = funding.delegation.data;
				const account = funding.account.data;
				if (!(delegation && account)) return;
				void modals.open(AutomaticPaymentsModal, {
					delegation: () => funding.delegation.data ?? delegation,
					autoSweep: () => (funding.account.data ?? account).autoSweep,
					source: funding.source,
				});
				return;
			}
		}
	};
}
