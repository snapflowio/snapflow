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
import type { ResourceHeaderProps } from './resource-header.svelte';

interface ResourceListPageProps extends ResourceHeaderProps {
	children: Snippet;
}
</script>

<script lang="ts">
import { keyboardScroll } from '#lib/components/page/keyboard-scroll.ts';
import { PAGE_BODY_SCROLL_CLASS } from '#lib/components/page/page-layout.ts';
import Resource from './resource.svelte';
import ResourceHeader from './resource-header.svelte';

let { children, ...header }: ResourceListPageProps = $props();
</script>

<Resource>
	<ResourceHeader {...header} />
	<div class={PAGE_BODY_SCROLL_CLASS} {@attach keyboardScroll}>
		{@render children()}
	</div>
</Resource>
