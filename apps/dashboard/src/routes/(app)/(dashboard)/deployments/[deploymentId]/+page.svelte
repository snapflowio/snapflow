<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import DeploymentOverview from '#lib/features/templates/components/deployment-overview.svelte';
import { getTemplateDeploymentDetail } from '#lib/features/templates/state/template-deployment-detail.svelte.ts';

const detail = getTemplateDeploymentDetail();
</script>

<svelte:head>
	<title>Overview · {detail.deployment.name} · Snapflow</title>
</svelte:head>

<DeploymentOverview />
