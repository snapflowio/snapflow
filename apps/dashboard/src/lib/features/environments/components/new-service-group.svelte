<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import PageSection from '#lib/components/detail/page-section.svelte';

interface NewServiceGroupProps {
	title: string;
	actions?: Snippet;
	children: Snippet;
}

let { title, actions, children }: NewServiceGroupProps = $props();
</script>

<PageSection {title} {actions}>
	<ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
		{@render children()}
	</ul>
</PageSection>
