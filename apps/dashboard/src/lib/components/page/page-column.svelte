<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import type { HeaderAction } from './header-actions.ts';
import type { PageBack } from './page-layout.ts';

interface PageColumnProps {
	children: Snippet;
	class?: ClassValue;
	title?: string;
	description?: string;
	back?: PageBack;
	actions?: readonly HeaderAction[];
	trailing?: Snippet;
	pending?: boolean;
}
</script>

<script lang="ts">
import { keyboardScroll } from '#lib/components/page/keyboard-scroll.ts';
import Resource from '#lib/components/resource/resource.svelte';
import type { ResourceCrumb } from '#lib/components/resource/resource-breadcrumbs.svelte';
import ResourceHeader from '#lib/components/resource/resource-header.svelte';
import { cn } from '#lib/utils/utils.ts';
import { PAGE_BODY_SCROLL_CLASS } from './page-layout.ts';

let {
	children,
	class: className,
	title,
	description,
	back,
	actions,
	trailing,
	pending = false,
}: PageColumnProps = $props();

const breadcrumbs = $derived<readonly ResourceCrumb[]>(
	back && title
		? [{ label: back.label, href: back.href }, { label: title }]
		: []
);
</script>

<Resource>
	{#if title}
		<ResourceHeader
			title={back ? undefined : title}
			{breadcrumbs}
			info={description}
			{actions}
			{trailing}
			{pending}
		/>
	{/if}
	<div class={PAGE_BODY_SCROLL_CLASS} {@attach keyboardScroll}>
		<div class={cn('flex w-full min-w-0 flex-col gap-4', className)}>
			{@render children()}
		</div>
	</div>
</Resource>
