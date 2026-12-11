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
const CARD_GRID_CLASS = 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3';
</script>

<script lang="ts">
import LayoutGrid from '@lucide/svelte/icons/layout-grid';
import EmptyState from '#lib/components/empty-state.svelte';
import FeedbackState from '#lib/components/feedback-state.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import Resource from '#lib/components/resource/resource.svelte';
import ResourceHeader from '#lib/components/resource/resource-header.svelte';
import ResourceNoResults from '#lib/components/resource/resource-no-results.svelte';
import ResourceSearchField from '#lib/components/resource/resource-search-field.svelte';
import ResourceViewSwitch from '#lib/components/resource/resource-view-switch.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import TemplateCard from '#lib/features/templates/components/template-card.svelte';
import TemplateFinePrint from '#lib/features/templates/components/template-fine-print.svelte';
import { TEMPLATE_OWNERS_NOTICE } from '#lib/features/templates/lib/template-catalog.ts';
import { TemplateGallery } from '#lib/features/templates/state/template-gallery.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import { resolve } from '$app/paths';

const gallery = new TemplateGallery();
</script>

<Resource>
	<ResourceHeader title="Templates" />
	<PageColumn class="gap-y-10">
		<div
			class="@container/toolbar flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
		>
			<ResourceSearchField
				value={gallery.search.value}
				onValueChange={(value) => (gallery.search.value = value)}
				placeholder="Search templates..."
				aria-label="Search templates"
				class="w-full md:max-w-64"
			/>
			<ResourceViewSwitch
				options={gallery.categoryOptions}
				value={gallery.category}
				onChange={gallery.changeCategory}
				aria-label="Category"
			/>
		</div>

		{#if gallery.query.isPending}
			<Skeleton
				class="h-56 rounded-2xl"
				groupClass={CARD_GRID_CLASS}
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
				<EmptyState icon={LayoutGrid} size="lg" title="No templates yet" />
			{/if}
		{:else}
			{#each gallery.groups as group (group.category)}
				<section
					aria-labelledby={`templates-${group.category}`}
					class="flex flex-col gap-y-6"
				>
					<div class="flex flex-col gap-y-1">
						<h2 id={`templates-${group.category}`} class="heading-xxs">
							{group.label}
						</h2>
						<p class="text-(--text-muted) text-sm">
							{pluralize(group.templates.length, 'template')}
						</p>
					</div>
					<ul class={CARD_GRID_CLASS}>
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
	</PageColumn>
</Resource>
