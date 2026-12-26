<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SanctionsCase, SanctionsCaseSource } from '@snapflow/api-client';

const ENTRY_REMOVED =
	'This entry is no longer on the list, so its details cannot be shown.';
const NOT_COLLECTED = 'Not collected';
const NONE = 'None';
const SHARED_LABEL = 'Same';
const MATCHED_LABEL = 'Matched';
const CELL_CLASS = 'wrap-break-word px-3 py-2 align-top';
const HEADING_CLASS =
	'px-3 py-2 text-left align-top font-medium text-(--text-muted)';

interface SanctionsMatchComparisonProps {
	sanctionsCase: SanctionsCase;
	match: SanctionsCaseSource;
}
</script>

<script lang="ts">
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import {
	listedAliases,
	listedCountries,
	type SanctionsCountry,
	screenedCountries,
} from '#lib/features/admin/lib/lists/sanctions-cases-list.ts';
import {
	SANCTIONED_PARTY_KIND_LABEL,
	SANCTIONS_CASE_STRENGTH_LABEL,
	SANCTIONS_LIST_LABEL,
} from '#lib/features/admin/lib/sanctions-labels.ts';
import { sentenceCase } from '#lib/utils/text.ts';

let { sanctionsCase, match }: SanctionsMatchComparisonProps = $props();

const subject = $derived(sanctionsCase.subject);
const screenedNames = $derived([...new Set(subject?.names ?? [])]);
const listed = $derived(match.listed);
const aliases = $derived(listedAliases(match));
const entry = $derived(
	`${SANCTIONS_LIST_LABEL[match.source]} ${match.entryId}`
);
</script>

{#snippet names(values: readonly string[], matched: string | null)}
	{#if values.length > 0}
		<ul class="flex flex-col gap-y-1">
			{#each values as value (value)}
				<li class="flex flex-wrap items-center gap-x-1.5">
					<span class="wrap-break-word">{value}</span>
					{#if value === matched}
						<Badge variant="warning" size="sm">{MATCHED_LABEL}</Badge>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<span class="text-(--text-subtle)">{NONE}</span>
	{/if}
{/snippet}

{#snippet countries(values: readonly SanctionsCountry[])}
	{#if values.length > 0}
		<ul class="flex flex-col gap-y-1">
			{#each values as country (country.code)}
				<li class="flex flex-wrap items-center gap-x-1.5">
					<span>{country.label}</span>
					{#if country.shared}
						<Badge variant="warning" size="sm">{SHARED_LABEL}</Badge>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<span class="text-(--text-subtle)">{NONE}</span>
	{/if}
{/snippet}

<div class="flex flex-col gap-2 rounded-lg border border-border p-3">
	<div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
		<span class="font-medium">{entry}</span>
		<Badge variant="outline" size="sm">Score {match.score}</Badge>
		<Badge variant="outline" size="sm">
			{SANCTIONS_CASE_STRENGTH_LABEL[match.strength]}
		</Badge>
	</div>
	{#if listed}
		<table class="w-full table-fixed border-collapse text-sm">
			<caption class="sr-only">
				What was screened next to list entry {entry}
			</caption>
			<thead>
				<tr class="border-border border-b">
					<th scope="col" class={[HEADING_CLASS, 'w-24']}>
						<span class="sr-only">Detail</span>
					</th>
					<th scope="col" class={HEADING_CLASS}>Screened</th>
					<th scope="col" class={HEADING_CLASS}>Listed party</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border">
				<tr>
					<th scope="row" class={HEADING_CLASS}>Name</th>
					<td class={CELL_CLASS}>
						{@render names(screenedNames, null)}
					</td>
					<td class={CELL_CLASS}>
						{@render names([listed.name], match.matchedName)}
					</td>
				</tr>
				<tr>
					<th scope="row" class={HEADING_CLASS}>Also known as</th>
					<td class={CELL_CLASS}>
						<span class="text-(--text-subtle)">{NONE}</span>
					</td>
					<td class={CELL_CLASS}>
						{@render names(aliases.shown, match.matchedName)}
						{#if aliases.hidden > 0}
							<p class="text-(--text-muted)">and {aliases.hidden} more</p>
						{/if}
					</td>
				</tr>
				<tr>
					<th scope="row" class={HEADING_CLASS}>Type</th>
					<td class={CELL_CLASS}>
						{sentenceCase(sanctionsCase.subjectType)}
					</td>
					<td class={CELL_CLASS}>{SANCTIONED_PARTY_KIND_LABEL[listed.kind]}</td>
				</tr>
				<tr>
					<th scope="row" class={HEADING_CLASS}>Countries</th>
					<td class={CELL_CLASS}>
						{@render countries(screenedCountries(sanctionsCase, match))}
					</td>
					<td class={CELL_CLASS}>
						{@render countries(listedCountries(match))}
					</td>
				</tr>
				<tr>
					<th scope="row" class={HEADING_CLASS}>Born</th>
					<td class={CELL_CLASS}>
						<span class="text-(--text-subtle)">{NOT_COLLECTED}</span>
					</td>
					<td class={CELL_CLASS}>
						{#if listed.dobYears.length > 0}
							{listed.dobYears.join(', ')}
						{:else}
							<span class="text-(--text-subtle)">{NONE}</span>
						{/if}
					</td>
				</tr>
				<tr>
					<th scope="row" class={HEADING_CLASS}>Programmes</th>
					<td class={CELL_CLASS}>
						<span class="text-(--text-subtle)">{NONE}</span>
					</td>
					<td class={CELL_CLASS}>
						{#if listed.programs.length > 0}
							{listed.programs.join(', ')}
						{:else}
							<span class="text-(--text-subtle)">{NONE}</span>
						{/if}
					</td>
				</tr>
			</tbody>
		</table>
	{:else}
		<FeedbackState variant="inline" message={ENTRY_REMOVED} />
	{/if}
</div>
