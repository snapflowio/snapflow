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
const DEPOSITS_REFUSED_LABEL = 'Deposits refused';
const SUSPENDED_LABEL = 'Suspended';
const WALLET_INFO =
	"Your team's self-custodial USDC wallet. It holds the balance in the escrow, signs with the passkeys of approved members and moves USDC sent to it into your balance.";

interface WalletStatus {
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
} as const satisfies Record<MemberKeyState, WalletStatus>;
</script>

<script lang="ts">
import { getPublicConfig } from '#lib/api/public-config.ts';
import Stat from '#lib/components/stat/stat.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import StatusDot from '#lib/components/ui/status/status-dot.svelte';
import {
	WalletSection,
	walletSectionHref,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/overview/well-footer-link.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import {
	explorerAddressUrl,
	explorerName,
	openExplorer,
} from '#lib/features/wallet/lib/explorer.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';

interface TeamWalletStatProps {
	funding: BillingFunding;
}

let { funding }: TeamWalletStatProps = $props();

const { chainId } = getPublicConfig().settlement;
const networkName = settlementChain(chainId).name;
const address = $derived(funding.wallet.address);
const status = $derived.by((): WalletStatus => {
	if (!address) return { label: 'Not created', tone: 'warning' };
	if (funding.account.data?.depositsDenied) {
		return { label: DEPOSITS_REFUSED_LABEL, tone: 'error' };
	}
	if (funding.account.data?.suspension) {
		return { label: SUSPENDED_LABEL, tone: 'error' };
	}
	return KEY_STATUS[funding.wallet.keyState];
});
const explorerHref = $derived(
	address ? explorerAddressUrl(chainId, address) : null
);
</script>

<Stat
	size="lg"
	label="Team wallet"
	info={WALLET_INFO}
	loading={funding.wallet.query.data === undefined}
>
	{#snippet actions()}
		<Chip
			size="compact"
			variant="secondary"
			href={walletSectionHref(WalletSection.Overview)}
			aria-label={address ? 'Manage team wallet' : 'Create team wallet'}
		>
			{address ? 'Manage' : 'Create'}
		</Chip>
	{/snippet}
	{#if address}
		<a
			href={walletSectionHref(WalletSection.Overview)}
			class="mono-id block truncate outline-none hover-hover:underline focus-visible:focus-ring"
		>
			{shortAddress(address)}
		</a>
	{:else}
		<span class="text-(--text-subtle)">{EMPTY_VALUE}</span>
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
				leftIcon={SquareArrowOutUpRight}
				class={WELL_FOOTER_LINK_CLASS}
				onclick={() => openExplorer(explorerHref)}
			>
				{`View on ${explorerName(chainId)}`}
			</Chip>
		{/if}
	{/snippet}
</Stat>
