<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import {
	type HostEarningsSummary,
	HostWithdrawalState,
	type PaymentWallet,
} from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import { getPublicConfig } from '#lib/api/public-config.ts';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusDot from '#lib/components/ui/status/status-dot.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import {
	automaticPayoutNote,
	BLOCKED_BY_LAW_NOTE,
	FUNDED_UNPAID_NOTE,
	LOCK_NOTE,
	shortDate,
	unsignedNote,
	WITHDRAWAL_FAILED_NOTE,
	withdrawalBlockedReason,
} from '#lib/features/earnings/lib/earnings-copy.ts';
import {
	HELD_STATUS,
	statusLabelProps,
	walletReadiness,
} from '#lib/features/earnings/lib/earnings-status.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import ArrowDownToLine from '~icons/keyline-icons/arrow-down-to-line-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import Wallet from '~icons/keyline-icons/wallet-two-tone';

interface EarningsStep {
	label: string;
	info?: string;
	microUsd: string | undefined;
	note?: Snippet;
	current?: boolean;
}

interface EarningsStatsProps {
	summary: HostEarningsSummary | undefined;
	wallet: PaymentWallet | undefined;
	showBlocked: boolean;
	manageReason?: string;
	onChangeWallet: () => void;
	onWithdraw: () => void;
}

let {
	summary,
	wallet,
	showBlocked,
	manageReason,
	onChangeWallet,
	onWithdraw,
}: EarningsStatsProps = $props();

const { unsignedUsageWriteOffDays } = getPublicConfig().settlement;
const readiness = $derived(walletReadiness(wallet?.sanctionsStatus));
const withdrawing = $derived(
	summary?.withdrawal.state === HostWithdrawalState.InProgress
);
const withdrawReason = $derived(
	manageReason ?? (summary && withdrawalBlockedReason(summary.withdrawal))
);
</script>

{#snippet step({ label, info, microUsd, note, current = false }: EarningsStep)}
	<li
		class={[
			'relative flex min-w-0 flex-col gap-y-2 px-5 py-4 not-first:border-border not-first:border-t @3xl/earnings:not-first:border-t-0 @3xl/earnings:not-first:border-l',
			current && 'bg-(--surface-active)',
		]}
	>
		<Stat {label} {info} loading={!summary}>
			{#if summary && microUsd !== undefined}
				<Money {microUsd} />
			{/if}
			{#snippet footer()}
				{@render note?.()}
			{/snippet}
		</Stat>
		<span
			aria-hidden="true"
			class="absolute top-1/2 -right-3 z-1 hidden size-6 -translate-y-1/2 items-center justify-center rounded-full bg-(--control) text-(--text-icon) raised-control @3xl/earnings:flex [li:last-child>&]:hidden"
		>
			<ChevronRight class="size-3.5" />
		</span>
	</li>
{/snippet}

{#snippet unpaidNote()}
	{#if summary && summary.heldReasons.length > 0}
		<ul class="flex flex-col gap-1">
			{#each summary.heldReasons as held (held.reason)}
				<li class="flex items-center gap-x-1.5">
					<StatusLabel {...statusLabelProps(HELD_STATUS[held.reason])} />
					<Money microUsd={held.amountMicroUsd} />
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet lockedNote()}
	{#if summary?.nextUnlockAt}
		<p>Next unlock {shortDate(summary.nextUnlockAt)}</p>
	{/if}
{/snippet}

{#snippet withdrawNote()}
	{#if summary?.withdrawal.lastAttemptFailed}
		<p class="text-(--text-error)">{WITHDRAWAL_FAILED_NOTE}</p>
	{/if}
	<Chip
		variant="primary"
		size="compact"
		leftIcon={ArrowDownToLine}
		class="self-start"
		disabledReason={withdrawReason}
		loading={withdrawing}
		onclick={onWithdraw}
	>
		{withdrawing ? 'Withdrawing' : 'Withdraw'}
	</Chip>
{/snippet}

{#snippet paidNote()}
	{#if summary}
		<p>Posted this year <Money microUsd={summary.postedThisYearMicroUsd} /></p>
	{/if}
{/snippet}

<section
	aria-label="Earnings summary"
	class="@container/earnings shrink-0 overflow-hidden surface-card"
>
	<ol class="grid grid-cols-1 @3xl/earnings:grid-cols-5">
		{@render step({
			label: 'Not signed yet',
			info: unsignedNote(unsignedUsageWriteOffDays),
			microUsd: summary?.unsignedMicroUsd,
		})}
		{@render step({
			label: 'Unpaid',
			info: FUNDED_UNPAID_NOTE,
			microUsd: summary?.accruedUnpostedMicroUsd,
			note: unpaidNote,
		})}
		{@render step({
			label: 'Locked',
			info: LOCK_NOTE,
			microUsd: summary?.lockedMicroUsd,
			note: lockedNote,
		})}
		{@render step({
			label: 'Withdrawable',
			info: summary ? automaticPayoutNote(summary) : undefined,
			microUsd: summary?.availableMicroUsd,
			note: withdrawNote,
			current: true,
		})}
		{@render step({
			label: 'Paid out this year',
			microUsd: summary?.withdrawnThisYearMicroUsd,
			note: paidNote,
		})}
	</ol>
	<div
		class="flex flex-wrap items-center gap-x-4 gap-y-2 border-border border-t px-5 py-3 text-sm"
	>
		<span class="text-(--text-muted)">Payout wallet</span>
		{#if wallet}
			<span class="mono-id whitespace-nowrap text-(--text-primary)">
				{shortAddress(wallet.address)}
			</span>
			<span class="flex items-center gap-x-1.5 text-(--text-muted)">
				<StatusDot label={readiness.label} tone={readiness.tone} />
				{#if readiness.description}
					<InfoTooltip content={readiness.description} />
				{/if}
			</span>
		{:else}
			<span class="text-(--text-subtle)">Not set</span>
		{/if}
		{#if showBlocked && summary}
			<span class="flex items-center gap-x-1.5 text-(--text-muted)">
				Blocked by law
				<Money
					class="text-(--text-primary)"
					microUsd={summary.blockedMicroUsd}
				/>
				<InfoTooltip
					content={BLOCKED_BY_LAW_NOTE}
					label="About blocked earnings"
				/>
			</span>
		{/if}
		<Chip
			variant={wallet ? 'secondary' : 'primary'}
			size="compact"
			leftIcon={Wallet}
			class="ml-auto"
			disabledReason={manageReason}
			onclick={onChangeWallet}
		>
			{wallet ? 'Change wallet' : 'Set payout wallet'}
		</Chip>
	</div>
</section>
