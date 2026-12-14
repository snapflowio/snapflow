/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { createContext } from 'svelte';
import { billingOverviewQueryOptions } from '#lib/api/billing/billing.ts';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { voucherDelegationQueryOptions } from '#lib/api/settlement/delegation.ts';
import {
	autoTopUpsQueryOptions,
	escrowAccountQueryOptions,
	hostEscrowBalanceQueryOptions,
} from '#lib/api/settlement/escrow.ts';
import { teamWalletQueryOptions } from '#lib/api/settlement/team-wallet-queries.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { billingNotices } from '#lib/features/billing/lib/billing-overview.ts';
import { DashboardMode } from '#lib/features/dashboard/lib/dashboard-mode.ts';
import { getDashboardMode } from '#lib/features/dashboard/state/dashboard-mode.svelte.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	SandboxView,
	sandboxViewStates,
} from '#lib/features/sandboxes/lib/sandbox-list-schema.ts';
import {
	type AttentionArea,
	type AttentionItem,
	AttentionSeverity,
	type AttentionSummary,
	attentionWeight,
	bySeverity,
	type SetupProgress,
} from '../lib/attention-item.ts';
import { billingAttentionItems } from '../lib/billing-attention.ts';
import {
	machinesAttentionItem,
	sandboxesAttentionItem,
} from '../lib/fleet-attention.ts';
import { payoutAttentionItems } from '../lib/payout-attention.ts';
import { setupAttention } from '../lib/setup-attention.ts';
import { walletAttentionItems } from '../lib/wallet-attention.ts';

const PASSIVE = { refetchInterval: false } as const;
const SANDBOX_ATTENTION_LIMIT = 100;

interface LoadingQuery {
	readonly isLoading: boolean;
}

export class Attention {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
	readonly #mode = getDashboardMode();
	readonly #payout = new HostPayoutReadiness();

	readonly #billingRead = $derived(this.#permission.can({ billing: ['read'] }));
	readonly #billingManage = $derived(
		this.#permission.can({ billing: ['manage'] })
	);
	readonly #walletKeysManage = $derived(
		this.#permission.can({ member: ['update'], billing: ['manage'] })
	);
	readonly #machinesRead = $derived(
		this.#permission.can({ machines: ['read'] })
	);
	readonly #canAddMachine = $derived(
		this.#permission.can({ machines: ['write'] })
	);
	readonly #hosting = $derived(this.#mode.current === DashboardMode.Host);

	readonly #overview = createQuery(() => ({
		...billingOverviewQueryOptions(),
		...PASSIVE,
		enabled: this.#billingRead,
	}));
	readonly #delegation = createQuery(() => ({
		...voucherDelegationQueryOptions(),
		...PASSIVE,
		enabled: this.#billingRead,
	}));
	readonly #autoTopUps = createQuery(() => ({
		...autoTopUpsQueryOptions(),
		...PASSIVE,
		enabled: this.#billingRead,
	}));
	readonly #account = createQuery(() => ({
		...escrowAccountQueryOptions(),
		...PASSIVE,
		enabled: this.#billingRead,
	}));
	readonly #hostBalance = createQuery(() => ({
		...hostEscrowBalanceQueryOptions(),
		...PASSIVE,
		enabled: this.#payout.canRead,
	}));
	readonly #machines = createQuery(() => ({
		...allMachinesQueryOptions(),
		...(this.#hosting ? {} : PASSIVE),
		enabled: this.#machinesRead,
	}));
	readonly #sandboxes = createQuery(() => ({
		...sandboxListQueryOptions({
			states: sandboxViewStates(SandboxView.Attention),
			limit: SANDBOX_ATTENTION_LIMIT,
		}),
		...PASSIVE,
	}));
	readonly #wallet = createQuery(() => ({
		...teamWalletQueryOptions(),
		...PASSIVE,
	}));

	readonly billing = $derived(
		billingNotices({
			overview: this.#overview.data,
			delegation: this.#delegation.data,
			autoTopUps: this.#autoTopUps.data,
			account: this.#account.data,
		})
	);

	readonly billingOverview = $derived(this.#overview.data);

	readonly #setup = $derived(
		setupAttention({
			emailVerified: this.#auth.user?.emailVerified,
			wallet: this.#wallet.data,
			funding:
				!this.#hosting && this.#account.data
					? {
							account: this.#account.data,
							delegation: this.#delegation.data,
							canManage: this.#billingManage,
						}
					: undefined,
			hosting: this.#hosting
				? {
						readiness: this.#payout.readiness,
						machines: this.#machines.data,
						canAddMachine: this.#canAddMachine,
					}
				: undefined,
		})
	);

	readonly items: readonly AttentionItem[] = $derived(
		[
			...billingAttentionItems(
				this.#billingRead ? this.billing : [],
				this.#billingManage
			),
			...payoutAttentionItems({
				balance: this.#hostBalance.data,
				readiness: this.#payout.readiness,
				hosting: this.#hosting,
			}),
			machinesAttentionItem(this.#machines.data ?? []),
			sandboxesAttentionItem(this.#sandboxes.data?.items.length ?? 0),
			...walletAttentionItems(this.#wallet.data, this.#walletKeysManage),
			...this.#setup.items,
		]
			.filter((item) => item !== null)
			.toSorted(bySeverity)
	);

	readonly setupProgress: SetupProgress = $derived(this.#setup.progress);

	readonly global: readonly AttentionItem[] = $derived(
		this.items.filter((item) => item.global)
	);

	readonly #settled = $derived(
		(
			[
				this.#overview,
				this.#delegation,
				this.#autoTopUps,
				this.#account,
				this.#hostBalance,
				this.#payout.query,
			] satisfies readonly LoadingQuery[]
		).every((query) => !query.isLoading)
	);

	#baseline = $state<ReadonlySet<string> | null>(null);

	constructor() {
		watch(
			[() => this.#settled, () => this.#auth.activeOrganizationId],
			([settled, organizationId], [, previousOrganizationId]) => {
				if (organizationId !== previousOrganizationId) this.#baseline = null;
				if (settled && this.#baseline === null) {
					this.#baseline = new Set(this.global.map((item) => item.id));
				}
			}
		);
	}

	arrivedMidSession = (item: AttentionItem): boolean =>
		this.#baseline !== null && !this.#baseline.has(item.id);

	readonly #issues: readonly AttentionItem[] = $derived(
		this.items.filter((item) => item.severity !== AttentionSeverity.Setup)
	);

	issuesIn = (area: AttentionArea): readonly AttentionItem[] =>
		this.#issues.filter((item) => item.area === area);

	summary = (area?: AttentionArea): AttentionSummary => {
		const open = area === undefined ? this.#issues : this.issuesIn(area);
		return {
			count:
				area === undefined
					? open.length
					: open.reduce((total, item) => total + attentionWeight(item), 0),
			blocking: open.some(
				(item) => item.severity === AttentionSeverity.Blocking
			),
		};
	};
}

export const [getAttention, setAttention] = createContext<Attention>();
