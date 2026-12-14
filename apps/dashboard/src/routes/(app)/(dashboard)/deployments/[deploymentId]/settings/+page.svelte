<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import PaneConnecting from '#lib/components/pane-connecting.svelte';
import DeploymentSettings from '#lib/features/templates/components/deployment-settings.svelte';
import { getTemplateDeploymentDetail } from '#lib/features/templates/state/template-deployment-detail.svelte.ts';

const detail = getTemplateDeploymentDetail();
</script>

<svelte:head>
	<title>Settings · {detail.deployment.name} · Snapflow</title>
</svelte:head>

{#if detail.template.data}
	<DeploymentSettings
		template={detail.template.data}
		deployment={detail.deployment}
		canWrite={detail.canWrite}
		canDelete={detail.canDelete}
		canDeleteData={detail.canDeleteData}
	/>
{:else}
	<PaneConnecting />
{/if}
