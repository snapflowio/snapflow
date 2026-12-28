<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Compose } from '@snapflow/api-client';

interface ComposeSourceSectionProps {
	compose: Compose;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { ComposeSourceType } from '@snapflow/api-client';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	COMPOSE_SOURCE_LABEL,
	COMPOSE_SOURCE_OPTIONS,
	composeSourceSearchSchema,
	savedComposeSourceLabel,
} from '#lib/features/compose/lib/compose-source.ts';
import {
	isGitProviderSource,
	SOURCE_PARAM,
} from '#lib/features/git-sources/lib/git-source.ts';
import {
	checkedRadioIn,
	recoverFocus,
} from '#lib/features/services/lib/recover-focus.ts';
import { sourceNote } from '#lib/features/services/lib/service-source.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import ComposeFileCard from './compose-file-card.svelte';
import ComposeGitSourceCard from './compose-git-source-card.svelte';

let { compose, canWrite }: ComposeSourceSectionProps = $props();

let section = $state<HTMLElement | null>(null);

const params = new SearchParams(composeSourceSearchSchema);
const selected = $derived(params.current[SOURCE_PARAM] ?? compose.sourceType);
const card = $derived({
	compose,
	canWrite,
	active: selected === compose.sourceType,
	note: sourceNote(
		savedComposeSourceLabel(compose),
		COMPOSE_SOURCE_LABEL[selected]
	),
});

async function select(source: ComposeSourceType): Promise<void> {
	await params.update({
		[SOURCE_PARAM]: source === compose.sourceType ? undefined : source,
	});
	await recoverFocus(() => checkedRadioIn(section));
}
</script>

{#snippet picker()}
	<ChipRadioCards
		label="Source"
		class="grid @sm/card:grid-cols-2 @2xl/card:grid-cols-3"
		options={COMPOSE_SOURCE_OPTIONS}
		value={selected}
		onValueChange={(source) => void select(source)}
	/>
{/snippet}

<div bind:this={section} class="contents">
	{#key selected}
		{#if selected === ComposeSourceType.Raw}
			<ComposeFileCard {...card} {picker} />
		{:else}
			<ComposeGitSourceCard
				{...card}
				{picker}
				provider={isGitProviderSource(selected) ? selected : null}
			/>
		{/if}
	{/key}
</div>
