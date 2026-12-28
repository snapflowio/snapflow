<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { DeploymentStatus } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import {
	deploymentStatusBadge,
	deploymentStatusLabel,
} from '#lib/features/deployments/lib/deployment-status.ts';

let { status }: { status: DeploymentStatus } = $props();
</script>

<Badge variant={deploymentStatusBadge(status)} size="sm">
	{deploymentStatusLabel(status)}
</Badge>
