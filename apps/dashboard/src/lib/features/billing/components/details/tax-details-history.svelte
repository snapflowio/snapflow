<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Tax details history';
const DESCRIPTION =
	'What applied from each date until the next one. It shows why a charge carried VAT or none.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { billingTaxEvidenceQueryOptions } from '#lib/api/billing/receipts.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { taxEvidenceLines } from '#lib/features/billing/lib/overview/billing-profile.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import DetailLines from './detail-lines.svelte';

const history = createQuery(() => billingTaxEvidenceQueryOptions());
</script>

<QueryView
	query={history}
	errorMessage="Couldn't load the tax details history"
	variant="inline"
	pending={null}
>
	{#snippet children(entries)}
		{#if entries.length > 0}
			<SectionCard title={TITLE} description={DESCRIPTION}>
				{#each entries as entry (entry.id)}
					<SettingsRow label={formatDateTime(entry.recordedAt)}>
						<DetailLines lines={taxEvidenceLines(entry)} />
					</SettingsRow>
				{/each}
			</SectionCard>
		{/if}
	{/snippet}
</QueryView>
