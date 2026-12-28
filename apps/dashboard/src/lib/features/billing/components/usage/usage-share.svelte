<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ShareBar from '#lib/features/home/components/widgets/share-bar.svelte';
import {
	formatSharePercent,
	sharePercent,
} from '#lib/features/home/lib/share.ts';

interface UsageShareProps {
	microUsd: string;
	totalMicroUsd: string;
}

let { microUsd, totalMicroUsd }: UsageShareProps = $props();

const share = $derived(sharePercent(BigInt(microUsd), BigInt(totalMicroUsd)));
</script>

<span class="flex items-center gap-2">
	<ShareBar percent={share} class="w-16 shrink-0 max-sm:hidden" />
	<span class="w-10 font-mono text-(--text-muted) text-xs tabular-nums">
		{formatSharePercent(share)}
	</span>
</span>
