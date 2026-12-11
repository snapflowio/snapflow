<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Boxes from '@lucide/svelte/icons/boxes';
import type { Snippet } from 'svelte';
import SectionError from '#lib/components/app/section-error.svelte';
import ResourceChromeFallback from '#lib/components/resource/resource-chrome-fallback.svelte';
import ResourceDetailShell from '#lib/components/resource/resource-detail-shell.svelte';
import DeploymentPhaseBadge from '#lib/features/templates/components/deployment-phase-badge.svelte';
import TemplateIcon from '#lib/features/templates/components/template-icon.svelte';
import { templateDeploymentTabs } from '#lib/features/templates/lib/template-deployment-tabs.ts';
import {
	setTemplateDeploymentDetail,
	TemplateDeploymentDetail,
} from '#lib/features/templates/state/template-deployment-detail.svelte.ts';
import { resolve } from '$app/paths';
import { page } from '$app/state';

interface DeploymentDetailLayoutProps {
	deploymentId: string;
	children: Snippet;
}

let { deploymentId, children }: DeploymentDetailLayoutProps = $props();

const DEPLOYMENTS_HREF = resolve('/(app)/(dashboard)/deployments');
const DEPLOYMENTS_CRUMB = {
	label: 'Deployments',
	href: DEPLOYMENTS_HREF,
	icon: Boxes,
};

const detail = setTemplateDeploymentDetail(
	new TemplateDeploymentDetail(() => deploymentId)
);
const tabs = $derived(templateDeploymentTabs(deploymentId, page.route.id));
</script>

{#if detail.query.isPending}
	<ResourceChromeFallback breadcrumbs={[DEPLOYMENTS_CRUMB]} {tabs} />
{:else if detail.query.isError || !detail.query.data}
	<SectionError
		title="Couldn't load this deployment"
		details={detail.query.error?.message}
		backHref={DEPLOYMENTS_HREF}
		backLabel="Back to deployments"
		onRetry={detail.query.refetch}
	/>
{:else}
	{const deployment = $derived(detail.query.data)}
	<ResourceDetailShell
		breadcrumbs={[DEPLOYMENTS_CRUMB, { label: deployment.name }]}
		actions={detail.headerActions}
		canWrite={detail.canWrite}
		pending={detail.pending}
		{tabs}
	>
		{#snippet status()}
			<DeploymentPhaseBadge {deployment} />
		{/snippet}
		{#snippet subtitle()}
			{#if detail.template.data}
				{@const template = detail.template.data}
				<a
					href={resolve('/(app)/(dashboard)/templates/[templateId]', {
						templateId: template.id,
					})}
					class="inline-flex w-fit min-w-0 items-center gap-x-2 rounded-sm text-(--text-muted) text-base outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) focus-visible:focus-ring"
				>
					<TemplateIcon {template} size="sm" />
					<span class="truncate">{template.presentation.name}</span>
				</a>
			{/if}
		{/snippet}
		{@render children()}
	</ResourceDetailShell>
{/if}
