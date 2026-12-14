<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ResourceCrumb } from './resource-breadcrumbs.svelte';
import type { ResourceTab } from './resource-tabs.svelte';

interface ResourceChromeFallbackProps {
	breadcrumbs: readonly ResourceCrumb[];
	tabs?: readonly ResourceTab[];
}

const PENDING_TABS_LABEL = 'Sections';
</script>

<script lang="ts">
import PageHeaderBar, {
	type PageBack,
} from '#lib/components/page/page-header-bar.svelte';
import { PAGE_CARD_SCROLL_CLASS } from '#lib/components/page/page-layout.ts';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import Resource from './resource.svelte';
import { orderDetailTabs } from './resource-detail-shell.svelte';
import ResourceTabs from './resource-tabs.svelte';

let { breadcrumbs, tabs }: ResourceChromeFallbackProps = $props();

const detailBack = $derived.by((): PageBack | undefined => {
	const parent = breadcrumbs.at(-1);
	return parent?.href ? { label: parent.label, href: parent.href } : undefined;
});
</script>

<Resource aria-busy="true">
	<div class={PAGE_CARD_SCROLL_CLASS}>
		<div class="flex shrink-0 justify-center px-4 pt-8 pb-4 md:px-8">
			<div class="flex w-full max-w-[1280px] flex-col gap-6">
				<PageHeaderBar back={detailBack}>
					{#snippet leading()}
						<div class="heading-xs">
							<Skeleton decorative class="h-[1.375em] w-48 rounded-lg" />
						</div>
					{/snippet}
				</PageHeaderBar>
				{#if tabs && tabs.length > 0}
					<ResourceTabs
						tabs={orderDetailTabs(tabs, true)}
						label={PENDING_TABS_LABEL}
					/>
				{/if}
			</div>
		</div>
	</div>
	<span role="status" class="sr-only">Loading</span>
</Resource>
