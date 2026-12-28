<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';

let { node }: { node: FilesystemNode } = $props();
</script>

<div class="flex min-w-0 flex-col">
	<h2 class="min-w-0 truncate text-(--text-primary) text-sm">{node.name}</h2>
	<OverflowText
		text={node.path}
		class="font-mono text-(--text-muted) text-xs"
	/>
</div>
