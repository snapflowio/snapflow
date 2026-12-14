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
import Well from '#lib/components/detail/well.svelte';
import FeedbackState from '#lib/components/feedback-state.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import ResourceTabs from '#lib/components/resource/resource-tabs.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	WalletTab,
	walletSearchSchema,
	walletTabHref,
	walletTabs,
} from '#lib/features/billing/lib/billing-wallet.ts';
import { getBillingActions } from '#lib/features/billing/state/billing-actions.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateWalletState from '#lib/features/wallet/components/create-wallet-state.svelte';
import ReceiveUsdcModal from '#lib/features/wallet/components/receive-usdc-modal.svelte';
import RecoveryModal from '#lib/features/wallet/components/recovery-modal.svelte';
import RecoverySection from '#lib/features/wallet/components/recovery-section.svelte';
import SendUsdcModal from '#lib/features/wallet/components/send-usdc-modal.svelte';
import TeamWalletOwnersSection from '#lib/features/wallet/components/team-wallet-owners-section.svelte';
import WalletActivitySection from '#lib/features/wallet/components/wallet-activity-section.svelte';
import WalletFeeConfirmModal from '#lib/features/wallet/components/wallet-fee-confirm-modal.svelte';
import WalletSummary from '#lib/features/wallet/components/wallet-summary.svelte';
import { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';

const billing = getBillingActions();
const permission = getOrganizationPermission();
const params = new SearchParams(walletSearchSchema);
const tab = $derived(params.current.tab);
const tabs = $derived(walletTabs(tab));
const wallet = new TeamWalletState();
const connected = new ConnectedWallet();
const canManageKeys = $derived(
	permission.can({ member: ['update'], billing: ['manage'] })
);
let recoveryOpen = $state(false);
let receiveOpen = $state(false);
let sendOpen = $state(false);

function setUpRecovery(): void {
	sendOpen = false;
	recoveryOpen = true;
}
</script>

<PageColumn title="Wallet" width="settings">
	{#if wallet.query.isError}
		<FeedbackState
			tone="error"
			resource="the team wallet"
			error={wallet.query.error}
			retrying={wallet.query.isFetching}
			onRetry={() => void wallet.query.refetch()}
		/>
	{:else if !wallet.query.isSuccess}
		<Well title="Balance" loading />
		<Skeleton class="h-40 rounded-2xl" />
	{:else if !wallet.wallet}
		<CreateWalletState {wallet} canCreate={billing.canManage} />
	{:else}
		{const account = $derived(wallet.wallet)}
		<ResourceTabs {tabs} label="Wallet views" />
		{#if tab === WalletTab.Overview}
			{#if canManageKeys && account.keyRemovalRequired}
				<Notice tone="error" title="A member who left still has a key">
					{#snippet action()}
						<Chip
							variant="secondary"
							size="compact"
							href={walletTabHref(WalletTab.Keys)}
						>
							Review keys
						</Chip>
					{/snippet}
				</Notice>
			{/if}
			{#if account.recoveryStatus === RecoveryStatus.None}
				<Notice tone="warning" title="Recovery is not set up">
					{#snippet action()}
						<Chip
							variant="secondary"
							size="compact"
							href={walletTabHref(WalletTab.Recovery)}
						>
							Set up
						</Chip>
					{/snippet}
				</Notice>
			{/if}
			<WalletSummary
				{wallet}
				{account}
				onReceive={() => (receiveOpen = true)}
				onSend={() => (sendOpen = true)}
			/>
		{:else if tab === WalletTab.Keys}
			<TeamWalletOwnersSection {wallet} {canManageKeys} />
		{:else if tab === WalletTab.Recovery}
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
		<ReceiveUsdcModal
			bind:open={receiveOpen}
			address={account.safeAddress}
			chainId={wallet.settlement.chainId}
		/>
		<SendUsdcModal
			bind:open={sendOpen}
			{wallet}
			onSetUpRecovery={setUpRecovery}
		/>
		<RecoveryModal bind:open={recoveryOpen} {wallet} {connected} />
		<WalletFeeConfirmModal
			confirmation={wallet.feeConfirmation}
			contracts={wallet.settlement}
		/>
	{/if}
</PageColumn>
