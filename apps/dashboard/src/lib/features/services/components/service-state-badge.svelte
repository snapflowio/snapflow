<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { type Service, ServiceRuntimeState } from '@snapflow/api-client';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import {
	serviceDeployStatusBadge,
	serviceDeployStatusLabel,
	serviceDeployStatusVisible,
	serviceStateLabel,
} from '#lib/features/services/lib/service-details.ts';

let { service }: { service: Service } = $props();
</script>

{#if service.runtimeState === ServiceRuntimeState.Stopped &&
	serviceDeployStatusVisible(service)}
	<Badge variant={serviceDeployStatusBadge(service)} size="sm">
		{serviceDeployStatusLabel(service)}
	</Badge>
{:else}
	<ResourceStateBadge
		state={service.runtimeState}
		label={serviceStateLabel(service.runtimeState)}
		errorReason={service.stateReason}
	/>
{/if}
