<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Exposure } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import { portState } from '#lib/features/sandboxes/lib/sandbox-ports.ts';

interface SandboxPortStateBadgeProps {
	exposure: Exposure;
	running: boolean;
}

let { exposure, running }: SandboxPortStateBadgeProps = $props();

const state = $derived(portState(exposure, running));
</script>

<Badge variant={state.variant} size="sm" dot tooltip={exposure.lastError}>
	{state.label}
</Badge>
