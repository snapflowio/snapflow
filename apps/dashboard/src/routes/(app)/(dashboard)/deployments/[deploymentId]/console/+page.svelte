<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import PageColumn from '#lib/components/page/page-column.svelte';
import PaneConnecting from '#lib/components/pane-connecting.svelte';
import DeploymentConsole from '#lib/features/templates/components/deployment-console.svelte';
import DeploymentToolboxPane from '#lib/features/templates/components/deployment-toolbox-pane.svelte';
import { getTemplateDeploymentDetail } from '#lib/features/templates/state/template-deployment-detail.svelte.ts';

const detail = getTemplateDeploymentDetail();
</script>

<svelte:head>
	<title>Console · {detail.deployment.name} · Snapflow</title>
</svelte:head>

<PageColumn>
	{#if detail.sandbox.data}
		<DeploymentToolboxPane
			sandbox={detail.sandbox.data}
			canWrite={detail.canWrite}
			stoppedMessage="Start the app to use its console."
		>
			{#snippet children(toolbox)}
				<DeploymentConsole
					{toolbox}
					definition={detail.template.data?.console}
				/>
			{/snippet}
		</DeploymentToolboxPane>
	{:else}
		<PaneConnecting />
	{/if}
</PageColumn>
