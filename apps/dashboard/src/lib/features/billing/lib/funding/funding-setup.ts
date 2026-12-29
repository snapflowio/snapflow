/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BillingProfile,
	type EscrowAccount,
	EscrowSignerStatus,
	type VoucherDelegation,
} from '@snapflow/api-client';
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { escrowDepositedMicroUsd } from '../escrow/escrow-balance.ts';
import { WalletSection, walletSectionHref } from './billing-wallet.ts';
import { fundingDialogHref } from './funding-dialog-link.ts';

export interface FundingSetupStep {
	id: string;
	title: string;
	action: string;
	dialog: FundingDialog | null;
	href: string;
	done: boolean;
}

function dialogStep(
	dialog: FundingDialog,
	title: string,
	action: string,
	done: boolean
): FundingSetupStep {
	return {
		id: dialog,
		title,
		action,
		dialog,
		href: fundingDialogHref(dialog),
		done,
	};
}

export function spendingAllowed(
	delegation: VoucherDelegation | undefined
): boolean {
	return delegation?.delegatedSigner?.status === EscrowSignerStatus.Active;
}

export function fundingSetupSteps(
	account: EscrowAccount,
	delegation: VoucherDelegation | undefined,
	profile: BillingProfile | null | undefined
): FundingSetupStep[] {
	return [
		{
			id: 'payer',
			title: 'Who is paying?',
			action: 'Answer',
			dialog: FundingDialog.Deposit,
			href: fundingDialogHref(FundingDialog.Deposit),
			done: profile !== null,
		},
		{
			id: 'team-wallet',
			title: 'Create wallet',
			action: 'Open wallet',
			dialog: null,
			href: walletSectionHref(WalletSection.Overview),
			done: account.teamWalletAddress !== null,
		},
		dialogStep(
			FundingDialog.AutomaticPayments,
			'Allow spending',
			'Allow',
			spendingAllowed(delegation)
		),
		dialogStep(
			FundingDialog.Deposit,
			'Add funds',
			'Add funds',
			BigInt(escrowDepositedMicroUsd(account)) > 0n ||
				BigInt(account.autoSweep.movingMicroUsd) > 0n
		),
	];
}

export function fundingSetupComplete(
	steps: readonly FundingSetupStep[]
): boolean {
	return steps.every((step) => step.done);
}

export function currentSetupStep(
	steps: readonly FundingSetupStep[]
): FundingSetupStep | null {
	return steps.find((step) => !step.done) ?? null;
}
