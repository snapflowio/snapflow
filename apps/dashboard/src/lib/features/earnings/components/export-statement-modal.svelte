<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const PREVIOUS_MONTH = -1;
const NEXT_MONTH = 1;
const EXPORT_FAILED = 'Could not export the statement';
const LATEST_MONTH_REASON = 'This is the latest month';

interface ExportStatementModalProps {
	machineName: (machineId: string | null) => string;
}
</script>

<script lang="ts">
import {
	fetchHostPostingsIn,
	fetchHostReductionsIn,
} from '#lib/api/settlement/host-earnings.ts';
import { fetchHostWithdrawalsIn } from '#lib/api/settlement/host-withdrawals.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	monthKey,
	monthRange,
	shiftMonth,
} from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import {
	statementCsv,
	statementFilename,
	statementMonthLabel,
} from '#lib/features/earnings/lib/statement.ts';
import { Path } from '#lib/routing/paths.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import { resolve } from '$app/paths';
import ChevronLeft from '~icons/keyline-icons/chevron-left-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import Download from '~icons/keyline-icons/download-two-tone';

let { machineName }: ExportStatementModalProps = $props();

const modal = useModal();
const latest = monthKey(new Date());
const monthLabelId = $props.id();
let month = $state(latest);
const atLatest = $derived(month >= latest);

function step(offset: number): void {
	modal.clearFailure();
	month = shiftMonth(month, offset);
}

async function download(): Promise<void> {
	let downloaded = false;
	await modal.run(async () => {
		const window = monthRange(month);
		const [postings, reductions, withdrawals] = await Promise.all([
			fetchHostPostingsIn(window),
			fetchHostReductionsIn(window),
			fetchHostWithdrawalsIn(window),
		]);
		downloadFile(
			statementCsv({ postings, reductions, withdrawals, machineName }, window),
			statementFilename(month)
		);
		downloaded = true;
	}, EXPORT_FAILED);
	if (downloaded) modal.settle();
}
</script>

<ModalHeader>Export statement</ModalHeader>
<ModalBody>
	<div class="flex items-center justify-between gap-3">
		<span id={monthLabelId} class="text-(--text-primary) text-sm">Month</span>
		<fieldset aria-labelledby={monthLabelId} class="flex min-w-0 items-center">
			<Chip
				variant="secondary"
				size="compact"
				class="rounded-r-none border-r-0"
				aria-label="Previous month"
				leftIcon={ChevronLeft}
				onclick={() => step(PREVIOUS_MONTH)}
			/>
			<span
				class="flex h-8 min-w-24 items-center justify-center border-border-control border-y bg-well px-3 font-mono text-(--text-primary) text-sm tabular-nums"
				aria-live="polite"
			>
				{statementMonthLabel(month)}
			</span>
			<Chip
				variant="secondary"
				size="compact"
				class="rounded-l-none border-l-0"
				aria-label="Next month"
				leftIcon={ChevronRight}
				disabledReason={atLatest ? LATEST_MONTH_REASON : null}
				onclick={() => step(NEXT_MONTH)}
			/>
		</fieldset>
	</div>
	<p class="text-(--text-muted) text-sm">
		Statements use the name on your
		<a
			class="rounded-xs text-(--text-secondary) underline underline-offset-4 outline-none focus-visible:focus-ring hover-hover:text-(--text-primary)"
			href={resolve(Path.HOST_PROFILE)}
			onclick={() => modal.settle()}
			>host profile</a
		>.
	</p>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			leftIcon={Download}
			loading={modal.pending}
			onclick={() => void download()}
		>
			Download CSV
		</Chip>
	{/snippet}
</ModalFooter>
