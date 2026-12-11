<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TemplateDeployment } from '@snapflow/api-client';

const NO_SECRETS_ACCESS = 'You need secret read access to see credentials';

interface DeploymentConnectSectionProps {
	deployment: TemplateDeployment;
	canReadSecrets: boolean;
	hasCredentials: boolean;
}
</script>

<script lang="ts">
import Eye from '@lucide/svelte/icons/eye';
import EyeOff from '@lucide/svelte/icons/eye-off';
import { TemplateOutputKind } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { templateDeploymentCredentialsQueryOptions } from '#lib/api/templates.ts';
import DetailSection from '#lib/components/detail/detail-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';

let {
	deployment,
	canReadSecrets,
	hasCredentials,
}: DeploymentConnectSectionProps = $props();

let revealed = $state(false);
const credentials = createQuery(() =>
	templateDeploymentCredentialsQueryOptions(deployment.id, revealed)
);
</script>

{#snippet revealAction()}
	<Chip
		size="compact"
		variant="secondary"
		leftIcon={revealed ? EyeOff : Eye}
		loading={revealed && credentials.isFetching}
		disabled={!canReadSecrets}
		title={canReadSecrets ? undefined : NO_SECRETS_ACCESS}
		onclick={() => (revealed = !revealed)}
	>
		{revealed ? 'Hide credentials' : 'Show credentials'}
	</Chip>
{/snippet}

<DetailSection
	title="Connect"
	action={hasCredentials ? revealAction : undefined}
	separated={false}
>
	{#if deployment.outputs.length === 0 && !revealed}
		<Notice
			title="Connection details appear once the app is reachable"
			description="Addresses are assigned while the deployment starts."
		/>
	{:else}
		<KeyValueList label="Connection details">
			{#each deployment.outputs as output (output.id)}
				<KeyValueRow
					label={output.label}
					value={output.value}
					mono={output.kind !== TemplateOutputKind.Text}
					copy={output.copyable ? output.value : null}
					copyLabel={`Copy ${output.label.toLowerCase()}`}
					href={output.kind === TemplateOutputKind.Url
						? output.value
						: undefined}
				/>
			{/each}
			{#if revealed}
				{#each credentials.data?.credentials ??
					[] as credential (credential.id)}
					<KeyValueRow
						label={credential.label}
						value={credential.value}
						mono
						copy={credential.copyable ? credential.value : null}
						copyLabel={`Copy ${credential.label.toLowerCase()}`}
					/>
				{/each}
			{/if}
		</KeyValueList>
		{#if revealed && credentials.isError}
			<Notice tone="error" title="Couldn't load the credentials" />
		{:else if revealed && credentials.data?.credentials.length === 0}
			<Notice title="This app has no credentials to show" />
		{/if}
	{/if}
</DetailSection>
