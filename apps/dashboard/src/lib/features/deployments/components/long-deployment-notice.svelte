<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DeploymentListItem } from '@snapflow/api-client';

interface LongDeploymentNoticeProps {
	deployment: DeploymentListItem;
	canCancel: boolean;
	onViewLog: (deploymentId: string) => void;
	onCancel: (deployment: DeploymentListItem) => void;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { longDeploymentDuration } from '#lib/features/deployments/lib/deployment-status.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';

let { deployment, canCancel, onViewLog, onCancel }: LongDeploymentNoticeProps =
	$props();

const duration = $derived(longDeploymentDuration(deployment, minuteClock.now));
</script>

{#snippet action()}
	<Chip
		size="compact"
		variant="secondary"
		onclick={() => onViewLog(deployment.id)}
	>
		View log
	</Chip>
	{#if canCancel}
		<Chip
			size="compact"
			variant="secondary"
			onclick={() => onCancel(deployment)}
		>
			Cancel deployment
		</Chip>
	{/if}
{/snippet}

{#if duration}
	<Notice
		announce={false}
		title={`This deployment has been running for ${duration}.`}
		description="The log shows what it is doing."
		{action}
	/>
{/if}
