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
import { provideFieldRows } from '#lib/components/form/field-rows.ts';

interface SettingsRowsProps {
	title?: string;
	children: Snippet;
}

let { title, children }: SettingsRowsProps = $props();

const titleId = $props.id();

provideFieldRows();
</script>

<section
	aria-labelledby={title ? titleId : undefined}
	class="flex min-w-0 flex-col border-border not-first:border-t *:px-6 *:data-settings-row:py-4 [&>[data-settings-row]+[data-settings-row]]:border-border [&>[data-settings-row]+[data-settings-row]]:border-t"
>
	{#if title}
		<h3 id={titleId} class="pt-5 text-(--text-muted) text-sm">{title}</h3>
	{/if}
	{@render children()}
</section>
