<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Domain } from '@snapflow/api-client';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';

let { domain }: { domain: Domain } = $props();
</script>

<span class="flex min-w-0 items-center gap-1.5 font-mono text-xs">
	<span class="truncate" title={domain.path}>{domain.path}</span>
	<ArrowRight class="size-3 shrink-0 text-(--text-icon)" />
	<span class="shrink-0">{domain.port}</span>
</span>
