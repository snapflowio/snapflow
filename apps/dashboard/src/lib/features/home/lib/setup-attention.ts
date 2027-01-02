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
	type Machine,
	PayoutReadiness,
	type ProjectStatistics,
	RecoveryStatus,
	type TeamWallet,
	type VoucherDelegation,
} from '@snapflow/api-client';
import {
	WalletSection,
	walletSectionHref,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import { fundingSetupSteps } from '#lib/features/billing/lib/funding/funding-setup.ts';
import {
	CREATE_COMMANDS,
	CreateCommandId,
	createCommandHref,
} from '#lib/features/dashboard/lib/create-commands.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import {
	type AttentionAction,
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

export interface SetupStep {
	id: string;
	area: AttentionArea;
	title: string;
	description?: string;
	action?: AttentionAction;
	done: boolean;
}

export interface SetupSources {
	emailVerified: boolean | undefined;
	wallet: TeamWallet | null | undefined;
	funding?: {
		account: EscrowAccount;
		delegation: VoucherDelegation | undefined;
		profile: BillingProfile | null | undefined;
		canManage: boolean;
	};
	deploying?: {
		statistics: ProjectStatistics;
		canCreateProject: boolean;
		canCreateService: boolean;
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

function recoveryStep(wallet: TeamWallet | null | undefined): SetupStep[] {
	if (!wallet) return [];
	return [
		{
			id: `${SETUP_ID_PREFIX}recovery`,
			area: AttentionArea.Account,
			title: 'Set up wallet recovery',
			description:
				'Keep access to the team wallet if every member key is lost.',
			action: {
				label: 'Set up',
				href: walletSectionHref(WalletSection.Recovery),
			},
			done: wallet.recoveryStatus !== RecoveryStatus.None,
		},
	];
}

function fundingSteps(funding: SetupSources['funding']): SetupStep[] {
	if (!funding) return [];
	return fundingSetupSteps(
		funding.account,
		funding.delegation,
		funding.profile
	).map((step) => ({
		id: `${SETUP_ID_PREFIX}${step.id}`,
		area: AttentionArea.Billing,
		title: step.title,
		action:
			funding.canManage || step.dialog === null
				? { label: step.action, href: step.href }
				: undefined,
		done: step.done,
	}));
}

function deployingSteps(deploying: SetupSources['deploying']): SetupStep[] {
	if (!deploying) return [];
	const { statistics, canCreateProject, canCreateService } = deploying;
	return [
		{
			id: `${SETUP_ID_PREFIX}project`,
			area: AttentionArea.Projects,
			title: 'Create a project',
			description:
				'A project holds the apps and databases that belong together.',
			action: canCreateProject
				? {
						label: 'New project',
						href: createCommandHref(CREATE_COMMANDS[CreateCommandId.Project]),
					}
				: undefined,
			done: statistics.projects > 0,
		},
		{
			id: `${SETUP_ID_PREFIX}service`,
			area: AttentionArea.Projects,
			title: 'Add your first service',
			description:
				'Deploy from a Git repository, a Docker image or a compose file.',
			action:
				canCreateService && statistics.projects > 0
					? { label: 'Open projects', href: resolvePath(Path.PROJECTS) }
					: undefined,
			done: statistics.services.length > 0,
		},
	];
}

function hostingSteps(hosting: SetupSources['hosting']): SetupStep[] {
	if (!hosting) return [];
	const steps: SetupStep[] = [];
	if (hosting.readiness !== undefined) {
		steps.push({
			id: `${SETUP_ID_PREFIX}payout-wallet`,
			area: AttentionArea.Payouts,
			title: 'Set a payout wallet',
			description: 'Machines can be listed once one is set.',
			action: { label: 'Open earnings', href: resolvePath(Path.EARNINGS) },
			done: hosting.readiness !== PayoutReadiness.NotSetUp,
		});
	}
	if (hosting.machines !== undefined) {
		steps.push({
			id: `${SETUP_ID_PREFIX}machine`,
			area: AttentionArea.Machines,
			title: 'Enroll a machine',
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
	steps: SetupStep[];
}

export function setupAttention(sources: SetupSources): SetupAttention {
	const steps = [
		...fundingSteps(sources.funding),
		...deployingSteps(sources.deploying),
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
		steps,
	};
}
