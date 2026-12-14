<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { TemplateDeployment } from '@snapflow/api-client';
import ResourceStateBadge, {
	type ResourceStateBadgeVariant,
} from '#lib/components/resource/resource-state-badge.svelte';
import {
	DEPLOYMENT_PHASE_BADGE_STATE,
	DEPLOYMENT_PHASE_LABEL,
} from '#lib/features/templates/lib/template-deployment-phase.ts';

interface DeploymentPhaseBadgeProps {
	deployment: Pick<TemplateDeployment, 'phase' | 'errorReason'>;
	variant?: ResourceStateBadgeVariant;
}

let { deployment, variant = 'pill' }: DeploymentPhaseBadgeProps = $props();
</script>

<ResourceStateBadge
	{variant}
	state={DEPLOYMENT_PHASE_BADGE_STATE[deployment.phase]}
	label={DEPLOYMENT_PHASE_LABEL[deployment.phase]}
	errorReason={deployment.errorReason}
/>
