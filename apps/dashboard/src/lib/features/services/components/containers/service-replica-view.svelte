<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import type { ServiceReplicas } from '#lib/features/services/state/service-replicas.svelte.ts';

interface ServiceReplicaViewProps {
	page: ServicePage;
	replicas: ServiceReplicas;
	children: Snippet;
}
</script>

<script lang="ts">
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import WorkloadPaneBox from '#lib/features/workloads/components/workload-pane-box.svelte';
import WorkloadPaneQuery from '#lib/features/workloads/components/workload-pane-query.svelte';
import PowerOff from '~icons/keyline-icons/power-off-two-tone';

let { page, replicas, children }: ServiceReplicaViewProps = $props();
</script>

{#snippet picker()}
	{#if replicas.options.length > 1 && replicas.selected}
		<ChipDropdown
			size="compact"
			aria-label="Replica"
			options={replicas.options}
			value={replicas.selected}
			onChange={replicas.select}
		/>
	{/if}
	{#if replicas.container}
		<ChipDropdown
			size="compact"
			aria-label="Container"
			options={replicas.containerOptions}
			value={replicas.container}
			onChange={replicas.selectContainer}
		/>
	{/if}
{/snippet}

<ServicePageFrame {page} actions={picker}>
	{#if replicas.query.data !== undefined && replicas.selected === null}
		<EmptyState
			icon={PowerOff}
			title="This service is not running"
			description="Deploy or start it, then come back to this page."
		/>
	{:else}
		<WorkloadPaneBox>
			<WorkloadPaneQuery
				query={replicas.query}
				errorMessage={replicas.query.error?.message}
				{children}
			/>
		</WorkloadPaneBox>
	{/if}
</ServicePageFrame>
