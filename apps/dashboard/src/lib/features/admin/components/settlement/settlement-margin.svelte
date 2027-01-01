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
const BLOCKED_SAFE_DIFFERS = '(differs from the Safe balance)';
const MARGIN_UNREAD =
	'The margin could not be read, so a shortfall would not show here.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { adminSettlementMarginQueryOptions } from '#lib/api/admin/settlement.ts';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Money from '#lib/components/ui/money.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import SettlementMarginModal from '#lib/features/admin/components/settlement/settlement-margin-modal.svelte';
import WithdrawMarginModal from '#lib/features/admin/components/settlement/withdraw-margin-modal.svelte';
import {
	BlockedSafeState,
	blockedSafeState,
	marginShort,
	marginWithdrawable,
} from '#lib/features/admin/lib/settlement-margin.ts';
import ArrowUpToLine from '~icons/keyline-icons/arrow-up-to-line-two-tone';
import ListNested from '~icons/keyline-icons/list-nested-two-tone';
import TriangleAlert from '~icons/keyline-icons/triangle-alert-two-tone';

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

{#if margin.isError}
	<div
		role="alert"
		class="flex max-w-[100cqw] flex-wrap items-center gap-x-2 @4xl/toolbar:max-w-[55cqw] gap-y-1 rounded-md border border-(--error) px-2 py-1 font-medium text-(--error) text-xs"
	>
		<TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />
		<span>{MARGIN_UNREAD}</span>
		<Chip
			size="compact"
			disabled={margin.isFetching}
			onclick={() => void margin.refetch()}
		>
			Retry
		</Chip>
	</div>
{:else if margin.data}
	<div
		class="flex max-w-[100cqw] flex-wrap items-center gap-x-4 @4xl/toolbar:max-w-[55cqw] gap-y-1 text-(--text-muted) text-xs"
	>
		{#if marginShort(margin.data)}
			<div
				role="alert"
				class="flex items-center gap-x-1.5 rounded-md border border-(--error) px-2 py-1 font-medium text-(--error)"
			>
				<TriangleAlert class="size-3.5 shrink-0" aria-hidden="true" />
				<span>Margin short by</span>
				<span><Money microUsd={margin.data.shortfallMicroUsd} /></span>
				<InfoTooltip content={SHORTFALL_INFO} label="About the shortfall" />
			</div>
		{/if}
		<dl class="contents">
			<div class="flex items-center gap-x-1.5">
				<dt>Spendable margin</dt>
				<dd class="flex items-center gap-x-1.5 text-(--text-primary)">
					<Money microUsd={margin.data.spendableMicroUsd} />
					<InfoTooltip content={MARGIN_INFO} label="About Spendable margin" />
				</dd>
			</div>
			<div class="flex items-center gap-x-1.5">
				<dt>Free on chain</dt>
				<dd><Money microUsd={margin.data.freeMicroUsd} /></dd>
			</div>
			<div class="flex flex-wrap items-center gap-x-1.5">
				<dt>In Blocked Property Safe</dt>
				{#if blockedSafeState(margin.data) === BlockedSafeState.Differs}
					<dd class="text-(--warning)">
						<Money microUsd={margin.data.blockedInSafeMicroUsd} />
						{BLOCKED_SAFE_DIFFERS}
					</dd>
				{:else}
					<dd><Money microUsd={margin.data.blockedInSafeMicroUsd} /></dd>
				{/if}
			</div>
		</dl>
		<Chip size="compact" leftIcon={ListNested} onclick={openBreakdown}>
			Breakdown
		</Chip>
		<Chip
			size="compact"
			leftIcon={ArrowUpToLine}
			disabled={!marginWithdrawable(margin.data)}
			onclick={openWithdrawal}
		>
			Withdraw fees
		</Chip>
	</div>
{:else}
	<Skeleton class="h-5 w-72 max-w-[100cqw]" />
{/if}
