/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type EscrowAccount,
	EscrowSignerStatus,
	type VoucherDelegation,
} from '@snapflow/api-client';
import { FundingDialog } from '#lib/routing/funding-dialog.ts';
import { WalletTab, walletTabHref } from './billing-wallet.ts';
import { escrowDepositedMicroUsd } from './escrow-balance.ts';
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

export function fundingSetupSteps(
	account: EscrowAccount,
	delegation: VoucherDelegation | undefined
): FundingSetupStep[] {
	return [
		{
			id: 'team-wallet',
			title: 'Create wallet',
			action: 'Open wallet',
			dialog: null,
			href: walletTabHref(WalletTab.Overview),
			done: account.teamWalletAddress !== null,
		},
		dialogStep(
			FundingDialog.Deposit,
			'Add funds',
			'Add funds',
			BigInt(escrowDepositedMicroUsd(account)) > 0n ||
				BigInt(account.autoSweep.movingMicroUsd) > 0n
		),
		dialogStep(
			FundingDialog.AutomaticPayments,
			'Turn on automatic payments',
			'Turn on',
			delegation?.delegatedSigner?.status === EscrowSignerStatus.Active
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
