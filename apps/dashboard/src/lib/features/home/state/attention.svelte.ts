/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SettlementParty } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { createContext } from 'svelte';
import { billingOverviewQueryOptions } from '#lib/api/billing/billing.ts';
import { billingProfileQueryOptions } from '#lib/api/billing/receipts.ts';
import { hostTaxProfileQueryOptions } from '#lib/api/host-tax-profile.ts';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { projectStatisticsQueryOptions } from '#lib/api/projects.ts';
import { sanctionsAccountCheckQueryOptions } from '#lib/api/sanctions-appeals.ts';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { voucherDelegationQueryOptions } from '#lib/api/settlement/delegation.ts';
import {
	autoTopUpsQueryOptions,
	escrowAccountQueryOptions,
	recentEscrowEventsQueryOptions,
} from '#lib/api/settlement/escrow.ts';
import {
	hostEarningsQueryOptions,
	hostReductionsQueryOptions,
} from '#lib/api/settlement/host-earnings.ts';
import { teamWalletQueryOptions } from '#lib/api/settlement/team-wallet-queries.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { billingNotices } from '#lib/features/billing/lib/overview/billing-overview.ts';
import {
	PAYOUT_PIN_EVENT_KINDS,
	PAYOUT_PIN_EVENTS_LIMIT,
	pendingPayoutChanges,
} from '#lib/features/earnings/lib/payout-changes.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';
import { SANDBOX_ACCESS } from '#lib/features/organizations/lib/organization-permission.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	SandboxView,
	sandboxViewStates,
} from '#lib/features/sandboxes/lib/sandbox-list-schema.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { accountCheckAttentionItem } from '../lib/account-check-attention.ts';
import {
	type AttentionArea,
	type AttentionItem,
	AttentionSeverity,
	type AttentionSummary,
	attentionWeight,
	bySeverity,
} from '../lib/attention-item.ts';
import { billingAttentionItems } from '../lib/billing-attention.ts';
import {
	machinesAttentionItem,
	sandboxesAttentionItem,
} from '../lib/fleet-attention.ts';
import {
	payoutAttentionItems,
	recentReductionsFrom,
} from '../lib/payout-attention.ts';
import { type SetupStep, setupAttention } from '../lib/setup-attention.ts';
import { walletAttentionItems } from '../lib/wallet-attention.ts';

const PASSIVE = { refetchInterval: false } as const;
const SANDBOX_ATTENTION_LIMIT = 100;

interface LoadingQuery {
	readonly isLoading: boolean;
}

export class Attention {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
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
	readonly #servicesRead = $derived(
		this.#permission.can({ projects: ['read'], services: ['read'] })
	);
	readonly #canCreateProject = $derived(
		this.#permission.can({ projects: ['write'] })
	);
	readonly #canCreateService = $derived(
		this.#permission.can({ services: ['write'] })
	);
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
	readonly #profile = createQuery(() => ({
		...billingProfileQueryOptions(),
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
	readonly #hostEarnings = createQuery(() => ({
		...hostEarningsQueryOptions(),
		...PASSIVE,
		enabled: this.#payout.canRead,
	}));
	readonly #reductionsFrom = $derived(recentReductionsFrom(minuteClock.now));
	readonly #hostReductions = createQuery(() => ({
		...hostReductionsQueryOptions(this.#reductionsFrom),
		...PASSIVE,
		enabled: this.#payout.canRead,
	}));
	readonly #payoutPinEvents = createQuery(() => ({
		...recentEscrowEventsQueryOptions({
			limit: PAYOUT_PIN_EVENTS_LIMIT,
			role: SettlementParty.Host,
			kind: [...PAYOUT_PIN_EVENT_KINDS],
		}),
		...PASSIVE,
		enabled: this.#payout.canRead,
	}));
	readonly #machines = createQuery(() => ({
		...allMachinesQueryOptions(),
		...PASSIVE,
		enabled: this.#machinesRead,
	}));
	readonly hosting = $derived((this.#machines.data?.length ?? 0) > 0);
	readonly #taxProfile = createQuery(() => ({
		...hostTaxProfileQueryOptions(),
		...PASSIVE,
		enabled: this.#payout.canRead && this.hosting,
	}));
	readonly #sandboxes = createQuery(() => ({
		...sandboxListQueryOptions({
			states: sandboxViewStates(SandboxView.Attention),
			limit: SANDBOX_ATTENTION_LIMIT,
		}),
		...PASSIVE,
		enabled: this.#permission.can(SANDBOX_ACCESS),
	}));
	readonly #statistics = createQuery(() => ({
		...projectStatisticsQueryOptions(),
		...PASSIVE,
		enabled: this.#servicesRead && !this.hosting,
	}));
	readonly #wallet = createQuery(() => ({
		...teamWalletQueryOptions(),
		...PASSIVE,
	}));
	readonly #accountCheck = createQuery(() => ({
		...sanctionsAccountCheckQueryOptions(),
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
				!this.hosting && this.#account.data
					? {
							account: this.#account.data,
							delegation: this.#delegation.data,
							profile: this.#profile.data,
							canManage: this.#billingManage,
						}
					: undefined,
			deploying:
				!this.hosting && this.#statistics.data
					? {
							statistics: this.#statistics.data,
							canCreateProject: this.#canCreateProject,
							canCreateService: this.#canCreateService,
						}
					: undefined,
			hosting: this.hosting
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
			accountCheckAttentionItem(this.#accountCheck.data, this.hosting),
			...payoutAttentionItems({
				taxProfile: this.#taxProfile.data,
				reductions: this.#hostReductions.data,
				payoutChanges: pendingPayoutChanges(
					this.#payoutPinEvents.data?.items ?? [],
					this.#payout.wallet?.address,
					minuteClock.now
				),
				hosting: this.hosting,
				now: minuteClock.now,
			}),
			machinesAttentionItem(this.#machines.data ?? []),
			sandboxesAttentionItem(this.#sandboxes.data?.items.length ?? 0),
			...walletAttentionItems(this.#wallet.data, this.#walletKeysManage),
			...this.#setup.items,
		]
			.filter((item) => item !== null)
			.toSorted(bySeverity)
	);

	readonly setupSteps: readonly SetupStep[] = $derived(this.#setup.steps);

	readonly setupSettled = $derived(
		(
			[
				this.#account,
				this.#delegation,
				this.#profile,
				this.#statistics,
				this.#machines,
				this.#payout.query,
				this.#wallet,
			] satisfies readonly LoadingQuery[]
		).every((query) => !query.isLoading)
	);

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
				this.#hostEarnings,
				this.#payout.query,
				this.#accountCheck,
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
