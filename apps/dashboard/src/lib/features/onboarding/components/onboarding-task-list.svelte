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

interface OnboardingTaskListProps {
	label: string;
	ref?: HTMLUListElement | null;
	children: Snippet;
}

let {
	label,
	ref = $bindable(null),
	children,
}: OnboardingTaskListProps = $props();
</script>

<ul
	bind:this={ref}
	tabindex="-1"
	aria-label={label}
	class="flex flex-col divide-y divide-border overflow-hidden outline-none rounded-xl border border-border"
>
	{@render children()}
</ul>
