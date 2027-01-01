<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EnvironmentSummary } from '@snapflow/api-client';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';

interface EnvironmentCardProps {
	environment: EnvironmentSummary;
	href: string;
	actions: readonly ResourceRowAction[];
}

const FALLBACK_DESCRIPTION = 'Environment';
</script>

<script lang="ts">
import ResourceCard from '#lib/components/resource/resource-card.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import { workloadCountsLabel } from '#lib/features/environments/lib/workload-counts.ts';
import Layers from '~icons/keyline-icons/layers-two-tone';

let { environment, href, actions }: EnvironmentCardProps = $props();
</script>

{#snippet footer()}
	<span class="flex items-center gap-2">
		{workloadCountsLabel(environment)}
		{#if environment.isDefault}
			<Badge size="sm">Default</Badge>
		{/if}
	</span>
{/snippet}

<ResourceCard
	id={environment.id}
	{href}
	title={environment.name}
	description={environment.description || FALLBACK_DESCRIPTION}
	icon={Layers}
	{footer}
	{actions}
/>
