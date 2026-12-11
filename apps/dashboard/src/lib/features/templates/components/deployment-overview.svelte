<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NOT_CHECKED = 'Not checked yet';
const REACHABLE = 'Reachable';
const UNREACHABLE = 'Not reachable';
</script>

<script lang="ts">
import { TemplateDeploymentPhase } from '@snapflow/api-client';
import DetailColumn from '#lib/components/detail/detail-column.svelte';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import DetailSection from '#lib/components/detail/detail-section.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeploymentConnectSection from '#lib/features/templates/components/deployment-connect-section.svelte';
import DeploymentProgress from '#lib/features/templates/components/deployment-progress.svelte';
import TemplateIcon from '#lib/features/templates/components/template-icon.svelte';
import TemplateInstructions from '#lib/features/templates/components/template-instructions.svelte';
import {
	DEPLOYMENT_PHASE_LABEL,
	deploymentFailureGuidance,
	deploymentUpgradeLabel,
	showsDeploymentProgress,
} from '#lib/features/templates/lib/template-deployment-phase.ts';
import { hasTemplateCredentials } from '#lib/features/templates/lib/template-input-values.ts';
import { getTemplateDeploymentDetail } from '#lib/features/templates/state/template-deployment-detail.svelte.ts';
import { resolve } from '$app/paths';

const detail = getTemplateDeploymentDetail();
const deployment = $derived(detail.deployment);
const template = $derived(detail.template.data);
const failure = $derived(deploymentFailureGuidance(deployment));
const upgrade = $derived(deploymentUpgradeLabel(deployment));
const settingsHref = $derived(
	resolve('/(app)/(dashboard)/deployments/[deploymentId]/settings', {
		deploymentId: deployment.id,
	})
);
const reachability = $derived.by(() => {
	if (deployment.externalProbeOk === null) return NOT_CHECKED;
	return deployment.externalProbeOk ? REACHABLE : UNREACHABLE;
});
</script>

{#snippet settingsAction()}
	<Chip size="compact" variant="secondary" href={settingsHref}> Review </Chip>
{/snippet}

<PageColumn class="gap-y-12">
	{#if failure}
		<Notice
			tone="error"
			title={DEPLOYMENT_PHASE_LABEL[deployment.phase]}
			info={deployment.errorReason ?? undefined}
			description={failure}
		/>
	{:else if deployment.phase === TemplateDeploymentPhase.Unreachable}
		<Notice
			tone="warning"
			title="The app runs but does not answer from the internet"
			description="Snapflow keeps checking. Look at the logs if this lasts."
		/>
	{/if}
	{#if upgrade}
		<Notice
			title={upgrade}
			description="A newer verified version of this template is available."
			action={settingsAction}
		/>
	{/if}

	{#if showsDeploymentProgress(deployment.phase)}
		<DeploymentProgress phase={deployment.phase} />
	{/if}

	<DeploymentConnectSection
		{deployment}
		canReadSecrets={detail.canReadSecrets}
		hasCredentials={template ? hasTemplateCredentials(template) : false}
	/>

	<DetailSection title="Details" separated={false}>
		<div class="grid grid-cols-1 items-start gap-x-12 gap-y-8 md:grid-cols-2">
			<DetailColumn title="Deployment">
				<DetailItem label="Template">
					{#if template}
						<a
							href={resolve('/(app)/(dashboard)/templates/[templateId]', {
								templateId: template.id,
							})}
							class="inline-flex min-w-0 items-center gap-2 rounded-sm outline-none hover-hover:underline focus-visible:focus-ring"
						>
							<TemplateIcon {template} size="sm" />
							<span class="truncate">{template.presentation.name}</span>
						</a>
					{:else}
						<span class="truncate">{deployment.templateId}</span>
					{/if}
				</DetailItem>
				<DetailItem label="Version" mono value={deployment.versionKey} />
				<DetailItem label="Phase since">
					<Timestamp value={deployment.phaseChangedAt} />
				</DetailItem>
				<DetailItem label="Created">
					<Timestamp value={deployment.createdAt} />
				</DetailItem>
			</DetailColumn>
			<DetailColumn title="Network">
				{#if deployment.address}
					<DetailItem label="Address">
						<CopyableText value={deployment.address} label="Copy address" />
					</DetailItem>
				{:else}
					<DetailItem label="Address" />
				{/if}
				<DetailItem label="Reachable from the internet" value={reachability} />
				<DetailItem label="Sandbox">
					<a
						href={resolve('/(app)/(dashboard)/sandboxes/[sandboxId]', {
							sandboxId: deployment.sandboxId,
						})}
						class="truncate font-mono text-xs leading-5 outline-none hover-hover:underline focus-visible:focus-ring"
					>
						{deployment.sandboxId}
					</a>
				</DetailItem>
			</DetailColumn>
		</div>
	</DetailSection>

	{#if template && template.presentation.instructions.length > 0}
		<DetailSection title="Getting started" separated={false}>
			<TemplateInstructions instructions={template.presentation.instructions} />
		</DetailSection>
	{/if}
</PageColumn>
