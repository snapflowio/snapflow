<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TaxReturnFiling } from '@snapflow/api-client';

const UNKNOWN_RECORDER = 'Account no longer exists';
const AMENDMENT_INFO =
	'Nothing was filed again. The return is the one above with the right receipt ID.';

interface TaxFilingHistoryProps {
	filings: readonly TaxReturnFiling[];
}
</script>

<script lang="ts">
import { TaxFilingKind } from '@snapflow/api-client';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import TaxReturnFactsSection from '#lib/features/admin/components/tax/tax-return-facts-section.svelte';
import {
	supersededFiling,
	TAX_FILING_KIND_LABEL,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';
import { formatDateTime } from '#lib/utils/format.ts';

let { filings }: TaxFilingHistoryProps = $props();
</script>

{#snippet record(filing: TaxReturnFiling)}
	<KeyValueRow
		label="Recorded by"
		value={filing.recordedByEmail}
		empty={UNKNOWN_RECORDER}
	/>
	<KeyValueRow label="Recorded" value={formatDateTime(filing.recordedAt)} />
{/snippet}

{#each filings as filing (filing.id)}
	{@const superseded = supersededFiling(filings, filing)}
	{#if filing.kind === TaxFilingKind.ReferenceAmendment}
		<ModalReviewSection title={TAX_FILING_KIND_LABEL[filing.kind]}>
			<KeyValueRow label="IRIS receipt" value={filing.filingReference} mono />
			<KeyValueRow
				label="Receipt before"
				value={superseded?.filingReference}
				mono
			/>
			<KeyValueRow label="Reason" value={filing.note} />
			{@render record(filing)}
		</ModalReviewSection>
		<p class="wrap-break-word text-(--text-muted) text-xs">{AMENDMENT_INFO}</p>
	{:else}
		<TaxReturnFactsSection
			title={TAX_FILING_KIND_LABEL[filing.kind]}
			facts={filing}
			previous={superseded}
		>
			<KeyValueRow label="IRIS receipt" value={filing.filingReference} mono />
			<KeyValueRow label="Filed" value={formatDateTime(filing.filedAt)} />
			{@render record(filing)}
		</TaxReturnFactsSection>
	{/if}
{/each}
