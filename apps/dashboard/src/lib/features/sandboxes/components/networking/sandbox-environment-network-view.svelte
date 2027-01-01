<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NO_ENVIRONMENT_TITLE = 'This sandbox is outside projects';
const NO_ENVIRONMENT_DESCRIPTION =
	'Put it into an environment to reach the databases and services there.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import EnvironmentNetworkCard from '#lib/features/sandboxes/components/networking/environment-network-card.svelte';
import EnvironmentNetworkStatus from '#lib/features/sandboxes/components/networking/environment-network-status.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { getSandboxDetailActions } from '#lib/features/sandboxes/state/sandbox-detail-actions.svelte.ts';
import Network from '~icons/keyline-icons/network-two-tone';

const detail = getSandboxDetail();
const { openEnvironment } = getSandboxDetailActions();
const environmentId = $derived(detail.sandbox.environmentId);
const environmentQuery = createQuery(() => ({
	...environmentQueryOptions(environmentId ?? ''),
	enabled: environmentId !== null && detail.canReadEnvironments,
}));
</script>

<SandboxPageFrame page={SandboxPage.EnvironmentNetwork}>
	{#if environmentId}
		<EnvironmentNetworkStatus
			sandbox={detail.sandbox}
			environmentMachineId={environmentQuery.data?.machineId}
			checking={environmentQuery.isLoading}
		/>
		<EnvironmentNetworkCard
			sandbox={detail.sandbox}
			canWrite={detail.canWrite}
		/>
	{:else}
		<EmptyState
			icon={Network}
			title={NO_ENVIRONMENT_TITLE}
			description={NO_ENVIRONMENT_DESCRIPTION}
		>
			{#snippet actions()}
				{#if detail.canChangeEnvironment}
					<Chip variant="secondary" onclick={openEnvironment}>
						Choose an environment
					</Chip>
				{/if}
			{/snippet}
		</EmptyState>
	{/if}
</SandboxPageFrame>
