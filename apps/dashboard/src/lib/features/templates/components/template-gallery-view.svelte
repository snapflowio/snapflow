<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface TemplateGalleryViewProps {
	projectId: string;
	environmentId: string;
}

const TITLE = 'Templates';
const SHEET = { size: ModalSize.Sheet } as const;
</script>

<script lang="ts">
import LayoutTemplate from '@lucide/svelte/icons/layout-template';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceFilterField from '#lib/components/resource/filter/resource-filter-field.svelte';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceCardGrid from '#lib/components/resource/resource-card-grid.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ChipCombobox from '#lib/components/ui/chip/chip-combobox.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import NewServicePage from '#lib/features/environments/components/new-service-page.svelte';
import {
	isTemplateScope,
	TEMPLATE_SCOPE_OPTIONS,
	TEMPLATE_SEARCH_PLACEHOLDER,
	TemplateScope,
} from '#lib/features/templates/lib/template-gallery.ts';
import { TemplateGallery } from '#lib/features/templates/state/template-gallery.svelte.ts';
import { afterNavigate } from '$app/navigation';
import TemplateCard from './template-card.svelte';
import TemplateSheet, { TemplateSheetResult } from './template-sheet.svelte';

let { projectId, environmentId }: TemplateGalleryViewProps = $props();

const gallery = new TemplateGallery();
let shownTemplateId: string | null = null;

afterNavigate(() => {
	const templateId = gallery.openTemplateId;
	if (templateId === shownTemplateId) return;
	if (templateId === null) {
		shownTemplateId = null;
		modals.closeAll();
		return;
	}
	shownTemplateId = templateId;
	void modals
		.open(
			TemplateSheet,
			{
				projectId,
				environmentId,
				templateId,
			},
			SHEET
		)
		.then((result) => {
			if (shownTemplateId !== templateId) return;
			shownTemplateId = null;
			if (result !== TemplateSheetResult.Created) gallery.close();
		});
});
const extraFilterCount = $derived(
	gallery.scope === TemplateScope.Bookmarked ? 1 : 0
);
</script>

{#snippet filters()}
	<ResourceFilterPanel>
		<ResourceFilterField label="Tags">
			<ChipCombobox
				multiple
				fullWidth
				aria-label="Filter by tag"
				placeholder="All tags"
				loading={gallery.tagsQuery.isPending}
				options={gallery.tagOptions}
				value={[...gallery.tags]}
				onChange={gallery.setTags}
			/>
		</ResourceFilterField>
	</ResourceFilterPanel>
{/snippet}

<NewServicePage
	{projectId}
	{environmentId}
	title={TITLE}
	description="Start from a ready-made Compose project. You can change everything after it is created."
	toolbar={{
		search: {
			value: gallery.search.value,
			onChange: (value) => (gallery.search.value = value),
			placeholder: TEMPLATE_SEARCH_PLACEHOLDER,
		},
		views: {
			options: TEMPLATE_SCOPE_OPTIONS,
			value: gallery.scope,
			onChange: (value) => {
				if (isTemplateScope(value)) gallery.setScope(value);
			},
			label: 'Templates shown',
		},
		filter: { active: gallery.tags.length > 0, content: filters },
		filterTags: gallery.filterTags,
		onClearFilters: () => gallery.setTags([]),
	}}
>
	<QueryView
		query={gallery.templatesQuery}
		errorMessage="Couldn't load templates"
		loadingMessage="Loading templates"
	>
		{#snippet children(templates)}
			{#if templates.length === 0}
				<ResourceListEmpty
					icon={LayoutTemplate}
					message="No templates found"
					search={gallery.search.value}
					filterCount={gallery.tags.length + extraFilterCount}
					filters={gallery.filterTags}
					resource="templates"
					onClear={gallery.clear}
				/>
			{:else}
				<ResourceCardGrid>
					{#each templates as template (template.id)}
						<TemplateCard {template} href={gallery.templateHref(template.id)} />
					{/each}
				</ResourceCardGrid>
			{/if}
		{/snippet}
	</QueryView>
</NewServicePage>
