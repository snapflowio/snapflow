<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { DomainVerificationRecord } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';

let { record }: { record: DomainVerificationRecord } = $props();

const parts = $derived([
	{ label: 'Name', value: record.name },
	{ label: 'Value', value: record.value },
]);
</script>

<div
	class="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface-3 p-4"
>
	<Badge size="sm">{record.type}</Badge>
	{#each parts as { label, value } (label)}
		<div class="flex min-w-0 items-start gap-3 text-sm">
			<span class="w-12 shrink-0 py-0.5 text-(--text-muted)">{label}</span>
			<code
				class="wrap-anywhere min-w-0 flex-1 py-0.5 font-mono text-(--text-primary) text-xs leading-5"
			>
				{value}
			</code>
			<CopyCodeButton
				code={value}
				label={`Copy ${record.type} ${label.toLowerCase()}`}
			/>
		</div>
	{/each}
</div>
