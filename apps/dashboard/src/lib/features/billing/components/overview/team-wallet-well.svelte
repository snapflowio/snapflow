<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { StatusDotTone } from '#lib/components/ui/status/status-dot.svelte';
import { MemberKeyState } from '#lib/features/wallet/state/team-wallet.svelte.ts';

const EMPTY_VALUE = '—';
const WALLET_INFO =
	"Your team's self-custodial USDC wallet. It holds the balance in the escrow, signs with the passkeys of approved members and moves USDC sent to it into your balance.";

interface WellStatus {
	label: string;
	tone: StatusDotTone;
}

const KEY_STATUS = {
	[MemberKeyState.None]: { label: 'No key for you yet', tone: 'warning' },
	[MemberKeyState.Pending]: {
		label: 'Your key awaits approval',
		tone: 'warning',
	},
	[MemberKeyState.Removing]: {
		label: 'Your key is being removed',
		tone: 'warning',
	},
	[MemberKeyState.Active]: { label: 'Ready', tone: 'success' },
} as const satisfies Record<MemberKeyState, WellStatus>;
</script>

<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { getPublicConfig } from '#lib/api/public-config.ts';
import Well from '#lib/components/detail/well.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import StatusDot from '#lib/components/ui/status/status-dot.svelte';
import {
	WalletTab,
	walletTabHref,
} from '#lib/features/billing/lib/billing-wallet.ts';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/well-footer-link.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import {
	explorerAddressUrl,
	explorerName,
	openExplorer,
} from '#lib/features/wallet/lib/explorer.ts';
import {
	ESCROW_FROZEN_BADGE,
	shortAddress,
} from '#lib/features/wallet/lib/payment-wallet.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';

interface TeamWalletWellProps {
	funding: BillingFunding;
}

let { funding }: TeamWalletWellProps = $props();

const { chainId } = getPublicConfig().settlement;
const networkName = settlementChain(chainId).name;
const address = $derived(funding.wallet.address);
const status = $derived.by((): WellStatus => {
	if (!address) return { label: 'Not created', tone: 'warning' };
	if (funding.account.data?.blockedAt) {
		return { label: ESCROW_FROZEN_BADGE.label, tone: 'error' };
	}
	return KEY_STATUS[funding.wallet.keyState];
});
const explorerHref = $derived(
	address ? explorerAddressUrl(chainId, address) : null
);
</script>

<Well
	title="Team wallet"
	info={WALLET_INFO}
	loading={!funding.wallet.query.isSuccess}
>
	{#snippet actions()}
		<Chip variant="secondary" href={walletTabHref(WalletTab.Overview)}>
			{address ? 'Manage' : 'Create'}
		</Chip>
	{/snippet}
	{#if address}
		<a
			href={walletTabHref(WalletTab.Overview)}
			class="heading-s w-fit truncate font-mono outline-none hover-hover:underline focus-visible:focus-ring"
		>
			{shortAddress(address)}
		</a>
	{:else}
		<p class="heading-s text-(--text-disabled)">{EMPTY_VALUE}</p>
	{/if}
	{#snippet footer()}
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
			<span>{networkName}</span>
			<StatusDot label={status.label} tone={status.tone} />
		</div>
		{#if explorerHref}
			<Chip
				variant="ghost"
				size="compact"
				leftIcon={ExternalLink}
				class={WELL_FOOTER_LINK_CLASS}
				onclick={() => openExplorer(explorerHref)}
			>
				{`View on ${explorerName(chainId)}`}
			</Chip>
		{/if}
	{/snippet}
</Well>
