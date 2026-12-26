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
import Chip from '#lib/components/ui/chip/chip.svelte';

interface OnboardingActionsProps {
	back?: () => void;
	children: Snippet;
}

let { back, children }: OnboardingActionsProps = $props();
</script>

<div class="flex flex-wrap items-center gap-2 pt-2">
	{#if back}
		<Chip variant="ghost" onclick={back}>Back</Chip>
	{/if}
	<div class="ml-auto flex flex-wrap items-center gap-2">
		{@render children()}
	</div>
</div>
