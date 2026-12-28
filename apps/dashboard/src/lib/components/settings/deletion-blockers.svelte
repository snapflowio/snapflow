<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Notice from '#lib/components/ui/notice.svelte';
import type { DeletionCheck } from './deletion-check.svelte.ts';

interface DeletionBlockersProps {
	check: DeletionCheck;
}

let { check }: DeletionBlockersProps = $props();
</script>

{#if check.loading}
	<p role="status" class="text-(--text-muted) text-sm">
		Checking what needs to happen first...
	</p>
{:else if check.error}
	<Notice tone="error" title={check.error} />
{:else if check.steps.length > 0}
	<div>
		<Notice tone="warning" title="Before you can delete" />
		<ul class="mt-2 list-disc space-y-1 pl-8 text-(--text-muted) text-sm">
			{#each check.steps as step, index (index)}
				<li>{step}</li>
			{/each}
		</ul>
	</div>
{/if}
