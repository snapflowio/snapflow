<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MARGIN_INFO =
	'What refunds, credits and treasury batches may spend: the free balance of the payouts contract minus what is owed to hosts, blocked for sanctions cases, owed as VAT, granted as refunds and prepaid by teams.';
const SHORTFALL_INFO =
	'The payouts contract holds less than its reserves. Nothing can be spent from the margin until this is resolved.';
const BLOCKED_SAFE_DIFFERS = 'Differs from the Safe balance';
const MARGIN_UNREAD =
	'The margin could not be read, so a shortfall would not show here.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { adminSettlementMarginQueryOptions } from '#lib/api/admin/settlement.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Money from '#lib/components/ui/money.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import SettlementMarginModal from '#lib/features/admin/components/settlement/settlement-margin-modal.svelte';
import WithdrawMarginModal from '#lib/features/admin/components/settlement/withdraw-margin-modal.svelte';
import {
	BlockedSafeState,
	blockedSafeState,
	marginShort,
	marginWithdrawable,
} from '#lib/features/admin/lib/settlement-margin.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import ArrowUpToLine from '~icons/keyline-icons/arrow-up-to-line-two-tone';
import ListNested from '~icons/keyline-icons/list-nested-two-tone';

const margin = createQuery(() => adminSettlementMarginQueryOptions());

function openBreakdown(): void {
	if (!margin.data) return;
	void modals.open(SettlementMarginModal, { margin: margin.data });
}

function openWithdrawal(): void {
	const opened = margin.data;
	if (!opened) return;
	void modals.open(WithdrawMarginModal, {
		margin: () => margin.data ?? opened,
	});
}
</script>

{#snippet retry()}
	<Chip
		size="compact"
		disabled={margin.isFetching}
		onclick={() => void margin.refetch()}
	>
		Retry
	</Chip>
{/snippet}

{#snippet marginActions()}
	<div class="flex flex-wrap gap-2">
		<Chip
			size="compact"
			variant="secondary"
			leftIcon={ListNested}
			disabled={!margin.data}
			onclick={openBreakdown}
		>
			Breakdown
		</Chip>
		<Chip
			size="compact"
			variant="secondary"
			leftIcon={ArrowUpToLine}
			disabled={!(margin.data && marginWithdrawable(margin.data))}
			onclick={openWithdrawal}
		>
			Withdraw fees
		</Chip>
	</div>
{/snippet}

{#snippet blockedFooter()}
	{#if margin.data &&
		blockedSafeState(margin.data) === BlockedSafeState.Differs}
		<p class="text-(--warning)">{BLOCKED_SAFE_DIFFERS}</p>
	{/if}
{/snippet}

{#if margin.isError}
	<Notice tone="error" title={MARGIN_UNREAD} action={retry} />
{:else}
	{#if margin.data && marginShort(margin.data)}
		<Notice
			tone="error"
			title={`Margin short by ${formatUsd(margin.data.shortfallMicroUsd)}`}
			description={SHORTFALL_INFO}
		/>
	{/if}
	<StatGroup label="Margin of the payouts contract">
		<Stat
			label="Spendable margin"
			info={MARGIN_INFO}
			loading={!margin.data}
			footer={marginActions}
		>
			{#if margin.data}
				<Money microUsd={margin.data.spendableMicroUsd} />
			{/if}
		</Stat>
		<Stat label="Free on chain" loading={!margin.data}>
			{#if margin.data}
				<Money microUsd={margin.data.freeMicroUsd} />
			{/if}
		</Stat>
		<Stat
			label="In Blocked Property Safe"
			loading={!margin.data}
			footer={blockedFooter}
		>
			{#if margin.data}
				<Money microUsd={margin.data.blockedInSafeMicroUsd} />
			{/if}
		</Stat>
	</StatGroup>
{/if}
