<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TaxFormRecord, TaxYearRecipient } from '@snapflow/api-client';

const DESCRIPTION =
	'Every tax form this organization signed, newest first. A signed form is never changed; a later signature adds a new one. Each download is recorded in the audit log.';

interface TaxFormsModalProps {
	recipient: TaxYearRecipient;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminTaxFormDocumentMutationOptions,
	adminTaxFormsQueryOptions,
} from '#lib/api/admin/tax.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import {
	NO_TAXPAYER_ID,
	taxFormTitle,
	taxRecipientName,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';
import { PendingDownloads } from '#lib/features/admin/state/pending-downloads.svelte.ts';
import { countryName } from '#lib/features/locations/lib/countries.ts';
import { TIN_TYPE_LABELS } from '#lib/features/tax/lib/tax-profile.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import FileArrowDown from '~icons/keyline-icons/file-arrow-down-two-tone';

let { recipient }: TaxFormsModalProps = $props();

const forms = createQuery(() =>
	adminTaxFormsQueryOptions(recipient.organizationId)
);
const document = createMutation(() => adminTaxFormDocumentMutationOptions());
const downloads = new PendingDownloads();

function download(form: TaxFormRecord): void {
	void downloads.run(form.id, async () => {
		const { data, filename } = await document.mutateAsync({
			organizationId: recipient.organizationId,
			formId: form.id,
		});
		downloadFile(data, filename);
	});
}
</script>

<ModalHeader>Tax forms of {taxRecipientName(recipient)}</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	<QueryView
		query={forms}
		errorMessage="Couldn't load the tax forms"
		variant="inline"
	>
		{#snippet children(history)}
			{#each history.forms as form (form.id)}
				<ModalReviewSection title={taxFormTitle(form)}>
					<KeyValueRow label="Name" value={form.legalName} />
					<KeyValueRow label="Country" value={countryName(form.country)} />
					<KeyValueRow
						label="Taxpayer ID"
						value={form.tinLast4
							? `${TIN_TYPE_LABELS[form.tinType]} ending in ${form.tinLast4}`
							: null}
						empty={NO_TAXPAYER_ID}
					/>
					<KeyValueRow
						label="Signed"
						value={`${formatDateTime(form.signedAt)} by ${form.signerName}`}
					/>
					{#if form.expiresAt}
						<KeyValueRow
							label="Expires"
							value={formatDateTime(form.expiresAt)}
						/>
					{/if}
					{#if form.invalidatedAt}
						<KeyValueRow
							label="Marked invalid"
							value={formatDateTime(form.invalidatedAt)}
						/>
					{/if}
					<KeyValueRow label="Document">
						<Chip
							variant="secondary"
							size="compact"
							leftIcon={FileArrowDown}
							aria-label={`Download ${taxFormTitle(form)}`}
							loading={downloads.has(form.id)}
							onclick={() => download(form)}
						>
							Download
						</Chip>
					</KeyValueRow>
				</ModalReviewSection>
			{:else}
				<p class="text-(--text-muted) text-sm">No tax form was signed yet.</p>
			{/each}
		{/snippet}
	</QueryView>
</ModalBody>
