<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { RecoveryStatus } from '@snapflow/api-client';
import { watch } from 'runed';
import { tick } from 'svelte';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import { focusMainContent } from '#lib/components/layouts/main-content.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	WALLET_SECTION_META,
	WalletSection,
	walletSectionHref,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import { spendingAllowed } from '#lib/features/billing/lib/funding/funding-setup.ts';
import { getBillingActions } from '#lib/features/billing/state/billing-actions.svelte.ts';
import { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateWalletState from '#lib/features/wallet/components/create-wallet-state.svelte';
import ReceiveUsdcModal from '#lib/features/wallet/components/receive-usdc-modal.svelte';
import RecoveryModal from '#lib/features/wallet/components/recovery-modal.svelte';
import RecoverySection from '#lib/features/wallet/components/recovery-section.svelte';
import SendUsdcModal from '#lib/features/wallet/components/send-usdc-modal.svelte';
import TeamWalletOwnersSection from '#lib/features/wallet/components/team-wallet-owners-section.svelte';
import WalletActivitySection from '#lib/features/wallet/components/wallet-activity-section.svelte';
import WalletSummary from '#lib/features/wallet/components/wallet-summary.svelte';
import AutoSweepRow from '../overview/payments/auto-sweep-row.svelte';

interface BillingWalletViewProps {
	section: WalletSection;
}

let { section }: BillingWalletViewProps = $props();

const billing = getBillingActions();
const permission = getOrganizationPermission();
const meta = $derived(WALLET_SECTION_META[section]);
const funding = new BillingFunding(() => billing.canManage);
const { wallet, connected } = funding;
const sweep = $derived(funding.account.data?.autoSweep ?? null);
const signReason = $derived(funding.signReason);
const showsSweep = $derived(
	sweep?.enabled || spendingAllowed(funding.delegation.data)
);
const canManageKeys = $derived(
	permission.can({ member: ['update'], billing: ['manage'] })
);
async function keepFocus(): Promise<void> {
	await tick();
	if (document.activeElement === document.body) focusMainContent();
}

watch(
	() => Boolean(wallet.wallet),
	(created) => {
		if (created) void keepFocus();
	},
	{ lazy: true }
);

function setUpRecovery(): void {
	void modals.open(RecoveryModal, { wallet, connected });
}

function receive(address: string): void {
	void modals.open(ReceiveUsdcModal, {
		address,
		chainId: wallet.settlement.chainId,
	});
}

function send(): void {
	void modals.open(SendUsdcModal, {
		wallet,
		onSetUpRecovery: canManageKeys ? setUpRecovery : null,
	});
}
</script>

<svelte:head>
	<title>{meta.title} · Billing · Snapflow</title>
</svelte:head>

<PageColumn title={meta.title} description={meta.description}>
	<QueryView query={wallet.query} errorMessage="Couldn't load the team wallet">
		{#snippet pending()}
			<StatGroup columns={1} label="Wallet balance">
				<Stat size="lg" label="Balance" loading />
			</StatGroup>
			<Skeleton class="h-40 rounded-2xl" />
		{/snippet}
		{#if !wallet.wallet}
			<CreateWalletState {wallet} canCreate={billing.canManage} />
		{:else}
			{const account = $derived(wallet.wallet)}
			{#if section === WalletSection.Overview}
				{#if account.recoveryStatus === RecoveryStatus.None}
					<Notice tone="warning" title="Recovery is not set up">
						{#snippet action()}
							{#if canManageKeys}
								<Chip
									variant="secondary"
									size="compact"
									href={walletSectionHref(WalletSection.Recovery)}
									aria-label="Set up recovery"
								>
									Set up
								</Chip>
							{/if}
						{/snippet}
					</Notice>
				{/if}
				<WalletSummary
					{wallet}
					{account}
					onReceive={() => receive(account.safeAddress)}
					onSend={send}
				/>
				{#if sweep && showsSweep}
					<SectionCard title="Deposits">
						<AutoSweepRow {funding} {sweep} {signReason} />
					</SectionCard>
				{/if}
			{:else if section === WalletSection.Keys}
				<TeamWalletOwnersSection {wallet} {canManageKeys} />
			{:else if section === WalletSection.Recovery}
				<RecoverySection
					{wallet}
					{account}
					{canManageKeys}
					primary
					onSetUp={setUpRecovery}
				/>
			{:else}
				<WalletActivitySection settlement={wallet.settlement} />
			{/if}
		{/if}
	</QueryView>
</PageColumn>
