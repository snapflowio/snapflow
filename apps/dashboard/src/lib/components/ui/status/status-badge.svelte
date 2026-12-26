<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { StatusRingTone } from './status-ring.svelte';

interface StatusBadgeProps {
	label: string;
	tone?: StatusRingTone;
	live?: boolean;
	description?: string | null;
}
</script>

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';

let { label, tone, live, description }: StatusBadgeProps = $props();
</script>

<Badge size="sm" variant={tone} {live} tooltip={description ?? undefined}>
	{label}
</Badge>
