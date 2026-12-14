<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template, TemplateDeployment } from '@snapflow/api-client';

const DOMAINS_INFO =
	'Serve the app on your own domain. Point a CNAME at Snapflow, then add the TXT record to verify it. Deleting the deployment removes its domains.';
const EMPTY_INFO = 'Add a domain to serve the app on it.';

interface DeploymentCustomDomainsProps {
	template: Pick<Template, 'exposures'>;
	deployment: Pick<TemplateDeployment, 'sandboxId'>;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { TemplateExposureProtocol } from '@snapflow/api-client';
import CustomDomainsSection from '#lib/features/custom-domains/components/custom-domains-section.svelte';

let { template, deployment, canWrite }: DeploymentCustomDomainsProps = $props();

const exposureLabels = $derived(
	Object.fromEntries(
		template.exposures
			.filter(({ protocol }) => protocol === TemplateExposureProtocol.Http)
			.map(({ name, label }) => [name, label])
	)
);
</script>

{#if Object.keys(exposureLabels).length > 0}
	<CustomDomainsSection
		sandboxId={deployment.sandboxId}
		{canWrite}
		description={DOMAINS_INFO}
		emptyDescription={EMPTY_INFO}
		{exposureLabels}
	/>
{/if}
