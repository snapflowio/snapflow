<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const LOADING_CARDS = 6;
</script>

<script lang="ts">
import LayoutGrid from '@lucide/svelte/icons/layout-grid';
import EmptyState from '#lib/components/empty-state.svelte';
import FeedbackState from '#lib/components/feedback-state.svelte';
import { PAGE_BODY_SCROLL_CLASS } from '#lib/components/page/page-layout.ts';
import Resource from '#lib/components/resource/resource.svelte';
import ResourceHeader from '#lib/components/resource/resource-header.svelte';
import ResourceNoResults from '#lib/components/resource/resource-no-results.svelte';
import ResourceViewSwitch from '#lib/components/resource/resource-view-switch.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import TemplateCard from '#lib/features/templates/components/template-card.svelte';
import TemplateFinePrint from '#lib/features/templates/components/template-fine-print.svelte';
import { TEMPLATE_OWNERS_NOTICE } from '#lib/features/templates/lib/template-catalog.ts';
import { TemplateGallery } from '#lib/features/templates/state/template-gallery.svelte.ts';
import { resolve } from '$app/paths';

const gallery = new TemplateGallery();
</script>

{#snippet categorySwitch()}
	<ResourceViewSwitch
		options={gallery.categoryOptions}
		value={gallery.category}
		onChange={gallery.changeCategory}
		aria-label="Category"
	/>
{/snippet}

<Resource>
	<ResourceHeader
		title="Templates"
		search={{
			value: gallery.search.value,
			onChange: (value) => (gallery.search.value = value),
			placeholder: 'Search templates...',
		}}
		trailing={categorySwitch}
	/>
	<div class={PAGE_BODY_SCROLL_CLASS}>
		<div class="flex w-full max-w-[1280px] flex-col gap-10 pt-8 pb-12">
			{#if gallery.query.isPending}
				<Skeleton
					class="h-32 rounded-2xl"
					groupClass="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
					repeat={LOADING_CARDS}
					fade
					label="Loading templates"
				/>
			{:else if gallery.query.isError}
				<FeedbackState
					tone="error"
					message="Couldn't load templates"
					error={gallery.query.error}
					retrying={gallery.query.isFetching}
					onRetry={() => void gallery.query.refetch()}
				/>
			{:else if gallery.groups.length === 0}
				{#if gallery.narrowed}
					<ResourceNoResults
						search={gallery.search.value}
						filterCount={gallery.narrowingTags.length}
						filters={gallery.narrowingTags}
						resource="templates"
						onClear={gallery.clearSearchAndFilters}
					/>
				{:else}
					<EmptyState icon={LayoutGrid} title="No templates yet" />
				{/if}
			{:else}
				{#each gallery.groups as group (group.category)}
					<section
						aria-labelledby={`templates-${group.category}`}
						class="flex flex-col gap-4"
					>
						<h2 id={`templates-${group.category}`} class="heading-xxs">
							{group.label}
						</h2>
						<ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
							{#each group.templates as template (template.id)}
								<li class="flex min-w-0 [&>*]:flex-1">
									<TemplateCard
										{template}
										href={resolve('/(app)/(dashboard)/templates/[templateId]', {
											templateId: template.id,
										})}
									/>
								</li>
							{/each}
						</ul>
					</section>
				{/each}
				<TemplateFinePrint text={TEMPLATE_OWNERS_NOTICE} />
			{/if}
		</div>
	</div>
</Resource>
