<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminSettlementMargin } from '@snapflow/api-client';

const DESCRIPTION =
	'What refunds, credits and treasury batches may spend. Everything is read at one block. The free balance of the payouts contract minus the reserves gives the spendable margin.';
const FREE_INFO =
	'Balance of the payouts contract above the earnings already posted to hosts.';
const PENDING_REDUCTIONS_INFO =
	'Locked host earnings that queued reductions return to the free balance once they are mined. Their refunds and blocks are already counted below.';
const PLUS = '+';
const SHORTFALL_TITLE = 'The margin does not cover its reserves';
const SHORTFALL_DESCRIPTION =
	'The payouts contract holds less than what is owed to hosts, blocked, owed as VAT, granted as refunds and prepaid by teams. Nothing can be spent from the margin. Do not execute treasury batches; find out where the money went before anything else is paid.';
const SAFE_DESCRIPTION =
	'Blocked money that was moved out of the payouts contract. It is not part of the free margin.';
const SAFE_NOT_CONFIGURED = 'No Safe configured';
const SAFE_DIFFERS_TITLE = 'The Safe balance differs from the books';
const SAFE_DIFFERS_DESCRIPTION =
	'The Blocked Property Safe holds a different amount than the recorded transfers and releases add up to. Record the missing transfer or release, or check the Safe.';
const MINUS = '−';

interface SettlementMarginModalProps {
	margin: AdminSettlementMargin;
}
</script>

<script lang="ts">
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	BlockedSafeState,
	blockedSafeState,
	hostReductionsPending,
	marginReserves,
	marginShort,
} from '#lib/features/admin/lib/settlement-margin.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

let { margin }: SettlementMarginModalProps = $props();

const short = $derived(marginShort(margin));
const safe = $derived(blockedSafeState(margin));
</script>

<ModalHeader>Margin breakdown</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	{#if short}
		<Notice
			tone="error"
			title={SHORTFALL_TITLE}
			description={SHORTFALL_DESCRIPTION}
		/>
	{/if}
	<section class="flex flex-col gap-y-2">
		<h3 class="card-title">Payouts contract</h3>
		<KeyValueList label="Margin of the payouts contract">
			<KeyValueRow
				align="end"
				label="Free in the contract"
				info={FREE_INFO}
				value={formatMicroUsd(margin.freeMicroUsd)}
			/>
			{#if hostReductionsPending(margin)}
				<KeyValueRow
					align="end"
					label="Coming back from hosts"
					info={PENDING_REDUCTIONS_INFO}
					value={`${PLUS} ${formatMicroUsd(margin.hostReductionsPendingMicroUsd)}`}
				/>
			{/if}
			{#each marginReserves(margin) as reserve (reserve.id)}
				<KeyValueRow
					align="end"
					label={reserve.label}
					info={reserve.info}
					value={`${MINUS} ${formatMicroUsd(reserve.microUsd)}`}
				/>
			{/each}
			{#if short}
				<KeyValueRow align="end" label="Short by">
					<span class="font-medium text-(--error)">
						{formatMicroUsd(margin.shortfallMicroUsd)}
					</span>
				</KeyValueRow>
			{/if}
			<KeyValueRow align="end" label="Spendable">
				<span class="font-medium">
					{formatMicroUsd(margin.spendableMicroUsd)}
				</span>
			</KeyValueRow>
		</KeyValueList>
	</section>
	<section class="flex flex-col gap-y-2">
		<h3 class="card-title">Blocked Property Safe</h3>
		<p class="wrap-break-word text-(--text-muted) text-sm">
			{SAFE_DESCRIPTION}
		</p>
		<KeyValueList label="Blocked Property Safe">
			<KeyValueRow
				align="end"
				label="Recorded as moved to the Safe"
				value={formatMicroUsd(margin.blockedInSafeMicroUsd)}
			/>
			<KeyValueRow
				align="end"
				label="Safe balance on chain"
				value={margin.blockedSafeBalanceMicroUsd === null
					? null
					: formatMicroUsd(margin.blockedSafeBalanceMicroUsd)}
				empty={SAFE_NOT_CONFIGURED}
			/>
		</KeyValueList>
		{#if safe === BlockedSafeState.Differs}
			<Notice
				tone="warning"
				title={SAFE_DIFFERS_TITLE}
				description={SAFE_DIFFERS_DESCRIPTION}
			/>
		{/if}
	</section>
</ModalBody>
