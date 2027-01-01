<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { type TeamWallet, TeamWalletOwnerStatus } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import AddressDisplay from '#lib/components/ui/address/address-display.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/overview/well-footer-link.ts';
import {
	MemberKeyState,
	type TeamWalletState,
} from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';
import { formatDate } from '#lib/utils/format.ts';
import ArrowDownLeft from '~icons/keyline-icons/arrow-down-left-two-tone';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';

interface WalletSummaryProps {
	wallet: TeamWalletState;
	account: TeamWallet;
	onReceive: () => void;
	onSend: () => void;
}

const BALANCE_UNAVAILABLE = '—';
const KEY_LABELS = {
	[MemberKeyState.None]: 'No key yet',
	[MemberKeyState.Pending]: 'Waiting for a team admin',
	[MemberKeyState.Active]: 'Active',
	[MemberKeyState.Removing]: 'Being removed',
} as const satisfies Record<MemberKeyState, string>;

let { wallet, account, onReceive, onSend }: WalletSummaryProps = $props();

const networkName = $derived(settlementChain(wallet.settlement.chainId).name);
const activeKeys = $derived(
	account.owners.filter(
		(owner) => owner.status === TeamWalletOwnerStatus.Active
	).length
);
</script>

<div class="flex flex-col gap-y-4">
	<StatGroup columns={1} label="Wallet balance">
		<Stat
			size="lg"
			label="Balance"
			unit={wallet.balance.data === undefined ? null : 'USDC'}
			info={`Your team's self-custodial USDC wallet on ${networkName}. The passkeys of approved members own it.`}
			loading={wallet.balance.isLoading}
		>
			{#snippet actions()}
				<Chip
					variant="secondary"
					size="compact"
					leftIcon={ArrowDownLeft}
					onclick={onReceive}
				>
					Receive
				</Chip>
			{/snippet}
			{#if wallet.balance.data !== undefined}
				<Money microUsd={wallet.balance.data} />
			{:else}
				<span aria-hidden="true" class="text-(--text-subtle)"
					>{BALANCE_UNAVAILABLE}</span
				>
				<span class="sr-only">Unavailable</span>
			{/if}
			{#snippet footer()}
				<AddressDisplay value={account.safeAddress} form="full" />
				<Chip
					variant="ghost"
					size="compact"
					leftIcon={ArrowUpRight}
					class={WELL_FOOTER_LINK_CLASS}
					onclick={onSend}
				>
					Send
				</Chip>
			{/snippet}
		</Stat>
	</StatGroup>
	<SectionCard title="Details">
		<KeyValueList framed={false} label="Wallet details">
			<KeyValueRow label="Your key" value={KEY_LABELS[wallet.keyState]} />
			<KeyValueRow label="Member keys" value={String(activeKeys)} />
			<KeyValueRow
				label="Account"
				value={account.deployed && account.deployedAt
					? `Deployed ${formatDate(account.deployedAt)}`
					: 'Deploys with its first transaction'}
			/>
			<KeyValueRow
				label="Network fees"
				value={account.deployed
					? 'Paid in USDC per transaction'
					: 'Snapflow pays for the first transaction'}
			/>
		</KeyValueList>
	</SectionCard>
</div>
