<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DESCRIPTION =
	'The VAT of the settled charges of the quarter per country and rate. The EU countries make the non-Union OSS return, GB makes the UK return. Submit the return to the tax authority, then mark it as filed here. Payments can be recorded only for a filed return.';
const PROVISIONAL_TITLE = 'These figures are provisional';
const PROVISIONAL_DESCRIPTION =
	'They can still change until the return is marked as filed.';
const PENDING_TITLE = 'Some taxed charges of this quarter are still pending';
const PENDING_DESCRIPTION =
	'They are not in the figures. Once they settle they are declared as corrections in a later return.';
const CORRECTIONS_INFO =
	'Changes to earlier quarters that were already filed. They are declared with this return.';
const UNTAXED_INFO =
	'Settled consumer revenue without VAT per country and region, to watch registration thresholds and US state sales tax. It is not part of the return.';
const NO_TAXED = 'No VAT was charged in this quarter.';
const FILE_COPY = {
	title: 'Mark the return as filed',
	text: 'The figures are frozen as they are now and every later change to this quarter is declared as a correction in the next return. Do this only after the return was submitted to the tax authority with exactly these figures. It cannot be undone.',
	confirmLabel: 'Mark as filed',
};

interface VatReturnModalProps {
	quarter: string;
	quarterLabel: string;
}
</script>

<script lang="ts">
import Download from '@lucide/svelte/icons/download';
import FileCheck from '@lucide/svelte/icons/file-check';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminVatReturnQueryOptions,
	downloadVatReturnMutationOptions,
	fileVatReturnMutationOptions,
} from '#lib/api/admin/vat.ts';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import { submitMutation } from '#lib/components/form/submit.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	type VatReturnLine,
	vatFilingLabel,
	vatReturnCorrectionLines,
	vatReturnTaxedLines,
	vatReturnUntaxedLines,
} from '#lib/features/admin/lib/lists/vat-payments-list.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

let { quarter, quarterLabel }: VatReturnModalProps = $props();

const report = createQuery(() => adminVatReturnQueryOptions(quarter));
const filing = createMutation(() => fileVatReturnMutationOptions());
const download = createMutation(() => downloadVatReturnMutationOptions());

const filed = $derived(
	report.data?.filedAt !== null && report.data !== undefined
);

function downloadCsv(): void {
	void submitMutation(async () => {
		const { data, filename } = await download.mutateAsync(quarter);
		downloadFile(data, filename);
	});
}

function markFiled(): void {
	void confirm({
		...FILE_COPY,
		tone: ConfirmTone.Danger,
		action: () => filing.mutateAsync(quarter),
	});
}
</script>

{#snippet lines(label: string, rows: readonly VatReturnLine[])}
	<KeyValueList {label}>
		{#each rows as row (row.id)}
			<KeyValueRow align="end" label={row.label} value={row.value} />
		{/each}
	</KeyValueList>
{/snippet}

<ModalHeader>VAT return for {quarterLabel}</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	{#if report.data}
		{@const taxed = vatReturnTaxedLines(report.data)}
		{@const corrections = vatReturnCorrectionLines(report.data)}
		{@const untaxed = vatReturnUntaxedLines(report.data)}
		{#if !filed}
			<Notice
				tone="warning"
				title={PROVISIONAL_TITLE}
				description={PROVISIONAL_DESCRIPTION}
			/>
		{/if}
		{#if report.data.pendingCharges}
			<Notice
				tone="warning"
				title={PENDING_TITLE}
				description={PENDING_DESCRIPTION}
			/>
		{/if}
		<section class="flex flex-col gap-y-2">
			<h3 class="card-title">VAT of the quarter</h3>
			{#if taxed.length > 0}
				{@render lines('VAT of the quarter per country and rate', taxed)}
			{:else}
				<FeedbackState variant="inline" message={NO_TAXED} />
			{/if}
		</section>
		{#if corrections.length > 0}
			<section class="flex flex-col gap-y-2">
				<h3 class="card-title">Corrections to earlier quarters</h3>
				<p class="wrap-break-word text-(--text-muted) text-sm">
					{CORRECTIONS_INFO}
				</p>
				{@render lines('Corrections to earlier quarters', corrections)}
			</section>
		{/if}
		<KeyValueList label="Return">
			<KeyValueRow
				align="end"
				label="Status"
				value={vatFilingLabel(report.data.filedAt)}
			/>
			<KeyValueRow align="end" label="VAT the return declares">
				<span class="font-medium">
					{formatMicroUsd(report.data.taxMicroUsd)}
				</span>
			</KeyValueRow>
		</KeyValueList>
		{#if untaxed.length > 0}
			<section class="flex flex-col gap-y-2">
				<h3 class="card-title">Consumer revenue without VAT</h3>
				<p class="wrap-break-word text-(--text-muted) text-sm">
					{UNTAXED_INFO}
				</p>
				{@render lines('Consumer revenue without VAT', untaxed)}
			</section>
		{/if}
	{:else if report.isError}
		<FeedbackState
			variant="inline"
			tone="error"
			message={adminLoadErrorMessage(report.error, 'the VAT return')}
			onRetry={() => void report.refetch()}
			retrying={report.isFetching}
		/>
	{:else}
		<Skeleton class="h-9" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</ModalBody>
{#snippet fileAction()}
	<Chip
		variant="primary"
		leftIcon={FileCheck}
		loading={filing.isPending}
		onclick={markFiled}
	>
		Mark as filed
	</Chip>
{/snippet}

<ModalFooter
	cancelLabel="Close"
	primary={report.data && !filed ? fileAction : undefined}
>
	{#snippet leading()}
		<Chip
			leftIcon={Download}
			disabled={report.data === undefined}
			loading={download.isPending}
			onclick={downloadCsv}
		>
			Download CSV
		</Chip>
	{/snippet}
</ModalFooter>
