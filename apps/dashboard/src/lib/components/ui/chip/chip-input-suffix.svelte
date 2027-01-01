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

interface ChipInputSuffixProps {
	children: Snippet;
}

let { children }: ChipInputSuffixProps = $props();
</script>

<span
	class="-mr-3 flex shrink-0 items-center self-stretch rounded-r-[inherit] border-border border-l bg-surface-hover px-2.5 text-(--text-muted) text-xs not-last:mr-0 not-last:rounded-none not-last:border-0 not-last:bg-transparent not-last:px-0"
	>{@render children()}</span
>
