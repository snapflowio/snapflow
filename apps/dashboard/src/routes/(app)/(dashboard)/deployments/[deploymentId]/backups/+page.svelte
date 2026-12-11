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
import DeploymentBackups from '#lib/features/templates/components/deployment-backups.svelte';
import { getTemplateDeploymentDetail } from '#lib/features/templates/state/template-deployment-detail.svelte.ts';

const detail = getTemplateDeploymentDetail();
</script>

<svelte:head>
	<title>Backups · {detail.deployment.name} · Snapflow</title>
</svelte:head>

{#if detail.sandbox.data}
	<DeploymentBackups sandbox={detail.sandbox.data} canWrite={detail.canWrite} />
{:else}
	<PaneConnecting />
{/if}
