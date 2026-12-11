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
	type Machine,
	PayoutReadiness,
	RecoveryStatus,
	type UserWallet,
	type VoucherDelegation,
} from '@snapflow/api-client';
import {
	WalletTab,
	walletTabHref,
} from '#lib/features/billing/lib/billing-wallet.ts';
import { fundingDialogHref } from '#lib/features/billing/lib/funding-dialog-link.ts';
import { fundingSetupSteps } from '#lib/features/billing/lib/funding-setup.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import {
	type AttentionAction,
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
	type SetupProgress,
} from './attention-item.ts';

interface SetupStep {
	id: string;
	area: AttentionArea;
	title: string;
	description?: string;
	action?: AttentionAction;
	done: boolean;
}

export interface SetupSources {
	emailVerified: boolean | undefined;
	wallet: UserWallet | null | undefined;
	funding?: {
		account: EscrowAccount;
		delegation: VoucherDelegation | undefined;
		canManage: boolean;
	};
	hosting?: {
		readiness: PayoutReadiness | undefined;
		machines: readonly Machine[] | undefined;
		canAddMachine: boolean;
	};
}

const SETUP_ID_PREFIX = 'setup-';

function emailStep(verified: boolean | undefined): SetupStep[] {
	if (verified === undefined) return [];
	return [
		{
			id: `${SETUP_ID_PREFIX}email`,
			area: AttentionArea.Account,
			title: 'Verify your email',
			description: 'Unlocks higher limits and account recovery.',
			action: { label: 'Open profile', href: resolvePath(Path.ACCOUNT) },
			done: verified,
		},
	];
}

function recoveryStep(wallet: UserWallet | null | undefined): SetupStep[] {
	if (!wallet) return [];
	return [
		{
			id: `${SETUP_ID_PREFIX}recovery`,
			area: AttentionArea.Account,
			title: 'Set up wallet recovery',
			description: 'Keep access to your Snapflow wallet if you lose a passkey.',
			action: { label: 'Set up', href: walletTabHref(WalletTab.Recovery) },
			done: wallet.recoveryStatus !== RecoveryStatus.None,
		},
	];
}

function fundingSteps(funding: SetupSources['funding']): SetupStep[] {
	if (!funding) return [];
	return fundingSetupSteps(funding.account, funding.delegation).map((step) => ({
		id: `${SETUP_ID_PREFIX}${step.dialog}`,
		area: AttentionArea.Billing,
		title: step.title,
		action: funding.canManage
			? { label: step.action, href: fundingDialogHref(step.dialog) }
			: undefined,
		done: step.done,
	}));
}

function hostingSteps(hosting: SetupSources['hosting']): SetupStep[] {
	if (!hosting) return [];
	const steps: SetupStep[] = [];
	if (hosting.readiness !== undefined) {
		steps.push({
			id: `${SETUP_ID_PREFIX}payout-wallet`,
			area: AttentionArea.Payouts,
			title: 'Set a payout wallet',
			description: 'Machines can be listed publicly once one is set.',
			action: { label: 'Open earnings', href: resolvePath(Path.EARNINGS) },
			done: hosting.readiness !== PayoutReadiness.NotSetUp,
		});
	}
	if (hosting.machines !== undefined) {
		steps.push({
			id: `${SETUP_ID_PREFIX}machine`,
			area: AttentionArea.Machines,
			title: 'Enrol a machine',
			action: hosting.canAddMachine
				? { label: 'Add machine', href: resolvePath(Path.MACHINES_ADD) }
				: undefined,
			done: hosting.machines.length > 0,
		});
	}
	return steps;
}

export interface SetupAttention {
	items: AttentionItem[];
	progress: SetupProgress;
}

export function setupAttention(sources: SetupSources): SetupAttention {
	const steps = [
		...fundingSteps(sources.funding),
		...hostingSteps(sources.hosting),
		...emailStep(sources.emailVerified),
		...recoveryStep(sources.wallet),
	];
	return {
		items: steps
			.filter((step) => !step.done)
			.map(({ done: _done, ...step }) => ({
				...step,
				severity: AttentionSeverity.Setup,
				tone: 'info',
				global: false,
			})),
		progress: {
			done: steps.filter((step) => step.done).length,
			total: steps.length,
		},
	};
}
