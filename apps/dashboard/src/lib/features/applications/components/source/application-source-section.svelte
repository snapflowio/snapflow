<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application } from '@snapflow/api-client';

interface ApplicationSourceSectionProps {
	application: Application;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { ApplicationSourceType } from '@snapflow/api-client';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import DockerSourceCard from '#lib/features/applications/components/docker-source-card.svelte';
import {
	applicationSourceSearchSchema,
	SOURCE_LABEL,
	SOURCE_OPTIONS,
	savedSourceLabel,
} from '#lib/features/applications/lib/application-source.ts';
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
import ApplicationGitSourceCard from './application-git-source-card.svelte';
import DockerfileSourceCard from './dockerfile-source-card.svelte';
import DropSourceCard from './drop-source-card.svelte';

let { application, canWrite }: ApplicationSourceSectionProps = $props();

let section = $state<HTMLElement | null>(null);

const params = new SearchParams(applicationSourceSearchSchema);
const selected = $derived(
	params.current[SOURCE_PARAM] ?? application.sourceType
);
const card = $derived({
	application,
	canWrite,
	active: selected === application.sourceType,
	note: sourceNote(savedSourceLabel(application), SOURCE_LABEL[selected]),
});

async function select(source: ApplicationSourceType): Promise<void> {
	await params.update({
		[SOURCE_PARAM]: source === application.sourceType ? undefined : source,
	});
	await recoverFocus(() => checkedRadioIn(section));
}
</script>

{#snippet picker()}
	<ChipRadioCards
		label="Source"
		class="grid @sm/card:grid-cols-2 @lg/card:grid-cols-3"
		options={SOURCE_OPTIONS}
		value={selected}
		onValueChange={(source) => void select(source)}
	/>
{/snippet}

<div bind:this={section} class="contents">
	{#key selected}
		{#if selected === ApplicationSourceType.Docker}
			<DockerSourceCard {...card} {picker} />
		{:else if selected === ApplicationSourceType.Dockerfile}
			<DockerfileSourceCard {...card} {picker} />
		{:else if selected === ApplicationSourceType.Drop}
			<DropSourceCard {...card} {picker} />
		{:else}
			<ApplicationGitSourceCard
				{...card}
				{picker}
				provider={isGitProviderSource(selected) ? selected : null}
			/>
		{/if}
	{/key}
</div>
