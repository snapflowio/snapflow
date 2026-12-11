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

interface TemplateFormCardProps {
	children: Snippet;
}

let { children }: TemplateFormCardProps = $props();
</script>

<div
	class="flex min-w-0 flex-col gap-6 rounded-2xl border border-border bg-surface-1 p-6"
>
	{@render children()}
</div>
