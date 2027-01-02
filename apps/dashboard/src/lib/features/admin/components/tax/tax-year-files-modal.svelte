<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const OPEN_YEAR_TITLE = 'The year is still open';
const OPEN_YEAR_DESCRIPTION =
	'Amounts and form data become final when the year is closed. The files are available from then on.';
const EXPORT_INFO =
	'Download each CSV file, upload it in the IRIS Taxpayer Portal, then mark it filed with the receipt ID IRIS gives. A file holds only the returns that are not filed yet, so a return added later is never uploaded together with returns IRIS already has.';
const DOWNLOAD_FIRST_HINT =
	'Download the file in this browser first. Marking it filed is checked against that download.';

const PAPER_KEY = 'paper';
const KEY_SEPARATOR = ':';

const PAPER_INFO =
	'Recipient copies for hosts who did not consent to electronic delivery, one recipient per page. Print and mail them by January 31.';
</script>

<script lang="ts">
import {
	TAX_PROFILE_LIMITS,
	TAX_YEAR_CHANGED_ERROR_CODE,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminTaxYearQueryOptions,
	exportTaxYearMutationOptions,
	fileTaxYearMutationOptions,
	type TaxReturnKind,
	type TaxYearFile,
	taxPaperCopiesMutationOptions,
} from '#lib/api/admin/tax.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import {
	fileParts,
	INFORMATION_RETURN_LABEL,
	taxYearClosed,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';
import { PendingDownloads } from '#lib/features/admin/state/pending-downloads.svelte.ts';
import { TaxExportDigests } from '#lib/features/admin/state/tax-export-digests.svelte.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import FileCheck from '~icons/keyline-icons/file-check-two-tone';

interface TaxYearFilesModalProps {
	year: number;
}

let { year }: TaxYearFilesModalProps = $props();

const summary = createQuery(() => adminTaxYearQueryOptions(year));
const exporting = createMutation(() => exportTaxYearMutationOptions());
const paperCopies = createMutation(() => taxPaperCopiesMutationOptions());
const filing = createMutation(() => fileTaxYearMutationOptions());

const closed = $derived(
	summary.data !== undefined && taxYearClosed(summary.data)
);
const digests = new TaxExportDigests();
const downloads = new PendingDownloads();
const exportFiles = $derived(summary.data?.exportFiles ?? []);
const paperParts = $derived(fileParts(summary.data?.paperCopyParts ?? 0));

function exportedFile(
	informationReturn: TaxReturnKind,
	part: number
): TaxYearFile {
	return { year, informationReturn, part };
}

function exportKey({ informationReturn, part }: TaxYearFile): string {
	return [informationReturn, part].join(KEY_SEPARATOR);
}

function paperKey(part: number): string {
	return [PAPER_KEY, part].join(KEY_SEPARATOR);
}

function exportFile(file: TaxYearFile): void {
	void downloads.run(exportKey(file), async () => {
		const { data, filename, digest } = await exporting.mutateAsync(file);
		digests.remember(file, digest);
		downloadFile(data, filename);
	});
}

function downloadPaperCopies(part: number): void {
	void downloads.run(paperKey(part), async () => {
		const { data, filename } = await paperCopies.mutateAsync({ year, part });
		downloadFile(data, filename);
	});
}

async function fileExported(
	file: TaxYearFile,
	digest: string,
	filingReference: string
): Promise<void> {
	const { informationReturn, part } = file;
	try {
		await filing.mutateAsync({
			year,
			body: { informationReturn, part, digest, filingReference },
		});
	} catch (error) {
		if (SnapflowError.fromUnknown(error).code === TAX_YEAR_CHANGED_ERROR_CODE) {
			digests.forget(file);
		}
		throw error;
	}
	digests.forget(file);
}

function markFiled(file: TaxYearFile): void {
	const digest = digests.of(file);
	if (digest === undefined) return;
	void modals.interrupt(AdminReasonModal, {
		title: 'Mark file filed',
		description: `Enter the receipt ID IRIS gave for file ${file.part} of ${INFORMATION_RETURN_LABEL[file.informationReturn]} for ${year}. Every return of the file becomes filed. If a return of the file changed after you downloaded it, nothing is marked and you are asked to download and upload the file again.`,
		label: 'IRIS receipt ID',
		placeholder: 'Receipt ID or confirmation number',
		confirmLabel: 'Mark filed',
		maxLength: TAX_PROFILE_LIMITS.FILING_REFERENCE,
		onSubmit: (filingReference: string) =>
			fileExported(file, digest, filingReference),
	});
}
</script>

<ModalHeader>Files for {year}</ModalHeader>
<ModalBody>
	{#if summary.data}
		{#if !closed}
			<Notice
				tone="warning"
				title={OPEN_YEAR_TITLE}
				description={OPEN_YEAR_DESCRIPTION}
			/>
		{/if}
		<SectionCard title="IRIS upload files" description={EXPORT_INFO}>
			{#each exportFiles as { informationReturn, parts } (informationReturn)}
				{#each parts as part (part)}
					{@const file = exportedFile(informationReturn, part)}
					{@const downloaded = digests.of(file) !== undefined}
					{@const fileLabel = `${INFORMATION_RETURN_LABEL[informationReturn]}, file ${part}`}
					<SettingsRow
						label={fileLabel}
						description={downloaded ? undefined : DOWNLOAD_FIRST_HINT}
						layout="inline"
					>
						<div class="flex flex-wrap gap-2">
							<Chip
								size="compact"
								leftIcon={Download}
								aria-label={`Download CSV: ${fileLabel}`}
								disabled={!closed}
								loading={downloads.has(exportKey(file))}
								onclick={() => exportFile(file)}
							>
								Download CSV
							</Chip>
							<Chip
								size="compact"
								leftIcon={FileCheck}
								aria-label={`Mark filed: ${fileLabel}`}
								disabled={!(closed && downloaded)}
								onclick={() => markFiled(file)}
							>
								Mark filed
							</Chip>
						</div>
					</SettingsRow>
				{/each}
			{:else}
				<p class="text-(--text-muted) text-sm">
					No returns left to file for {year}.
				</p>
			{/each}
		</SectionCard>
		<SectionCard title="Paper recipient copies" description={PAPER_INFO}>
			{#each paperParts as part (part)}
				<SettingsRow
					label={`Paper copies, file ${part} of ${paperParts.length}`}
					layout="inline"
				>
					<Chip
						size="compact"
						leftIcon={Download}
						aria-label={`Download PDF: paper copies, file ${part}`}
						loading={downloads.has(paperKey(part))}
						onclick={() => downloadPaperCopies(part)}
					>
						Download PDF
					</Chip>
				</SettingsRow>
			{:else}
				<p class="text-(--text-muted) text-sm">
					{closed
						? 'No paper copies to mail.'
						: 'Paper copies are available once the year is closed.'}
				</p>
			{/each}
		</SectionCard>
	{:else if summary.isError}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="the tax year"
			retrying={summary.isFetching}
			onRetry={() => void summary.refetch()}
		/>
	{:else}
		<Skeleton class="h-9" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</ModalBody>
