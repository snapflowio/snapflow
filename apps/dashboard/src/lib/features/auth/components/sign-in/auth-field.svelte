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
import FieldMessage from '#lib/components/form/field-message.svelte';
import Label from '#lib/components/ui/label.svelte';

interface AuthFieldProps {
	id: string;
	label: string;
	errors?: readonly string[];
	action?: Snippet;
	children: Snippet;
}

let { id, label, errors = [], action, children }: AuthFieldProps = $props();
</script>

<div class="space-y-2">
	<div class="flex items-center justify-between">
		<Label for={id}>{label}</Label>
		{@render action?.()}
	</div>
	{@render children()}
	{#if errors.length > 0}
		<div id={`${id}-error`} class="space-y-1">
			{#each errors as message (message)}
				<FieldMessage {message} />
			{/each}
		</div>
	{/if}
</div>
