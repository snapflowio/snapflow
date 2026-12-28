<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { DeploymentStatus, type PreviewDeployment } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import { latestPreviewDeployment } from '#lib/features/previews/lib/preview.ts';
import {
	serviceDeployStatusBadge,
	serviceDeployStatusLabel,
} from '#lib/features/services/lib/service-details.ts';

let { preview }: { preview: PreviewDeployment } = $props();

const latest = $derived(latestPreviewDeployment(preview));
</script>

{#if latest?.status === DeploymentStatus.Queued}
	<DeploymentStatusBadge status={latest.status} />
{:else}
	<Badge variant={serviceDeployStatusBadge(preview)} size="sm">
		{serviceDeployStatusLabel(preview)}
	</Badge>
{/if}
