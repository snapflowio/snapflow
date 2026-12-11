<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { TemplateDeploymentPhase } from '@snapflow/api-client';
import StatusRing from '#lib/components/ui/status/status-ring.svelte';
import {
	DEPLOYMENT_PROGRESS_STEPS,
	DEPLOYMENT_STEP_RING,
	deploymentStepStatuses,
} from '#lib/features/templates/lib/template-deployment-phase.ts';
import { cn } from '#lib/utils/utils.ts';

interface DeploymentProgressProps {
	phase: TemplateDeploymentPhase;
}

let { phase }: DeploymentProgressProps = $props();

const statuses = $derived(deploymentStepStatuses(phase));
</script>

<ol
	aria-label="Deployment progress"
	class="grid grid-cols-1 overflow-hidden rounded-2xl border border-border md:grid-cols-3 md:divide-x md:divide-border max-md:divide-y max-md:divide-border"
>
	{#each DEPLOYMENT_PROGRESS_STEPS as step, index (step.phase)}
		{const status = $derived(statuses[index] ?? 'waiting')}
		<li
			aria-current={status === 'current' ? 'step' : undefined}
			class={cn(
				'flex gap-x-3 px-6 py-5',
				status === 'current' && 'bg-surface-3'
			)}
		>
			<StatusRing
				{...DEPLOYMENT_STEP_RING[status]}
				class="mt-0.5 size-5 shrink-0"
			/>
			<div class="flex min-w-0 flex-col gap-y-1">
				<span
					class={cn(
						'text-sm',
						status === 'waiting'
							? 'text-(--text-muted)'
							: 'text-(--text-primary)'
					)}
				>
					{step.title}
				</span>
				<span class="text-pretty text-(--text-subtle) text-xs">
					{step.description}
				</span>
			</div>
		</li>
	{/each}
</ol>
