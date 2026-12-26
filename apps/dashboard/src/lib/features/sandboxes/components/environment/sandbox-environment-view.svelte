<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const STOP_TO_CHANGE_REASON = 'Stop the sandbox to change its secrets';
</script>

<script lang="ts">
import { WorkloadState } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import {
	allSecretsQueryOptions,
	sandboxSecretBindingsQueryOptions,
} from '#lib/api/secrets.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import {
	SANDBOX_ACTION_PENDING_REASON,
	SECRET_USE_PERMISSION_REASON,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import SandboxSecretsCard from './sandbox-secrets-card.svelte';

const detail = getSandboxDetail();
const sandbox = $derived(detail.sandbox);
const variables = $derived(Object.entries(sandbox.env));
const bindingsQuery = createQuery(() => ({
	...sandboxSecretBindingsQueryOptions(sandbox.id),
	enabled: detail.canReadSecrets,
}));
const secretsQuery = createQuery(() => ({
	...allSecretsQueryOptions(),
	enabled: detail.canReadSecrets,
}));
const failedQuery = $derived(
	secretsQuery.isError ? secretsQuery : bindingsQuery
);
const blockedReason = $derived.by(() => {
	if (!detail.canUseSecrets) return SECRET_USE_PERMISSION_REASON;
	if (detail.pending) return SANDBOX_ACTION_PENDING_REASON;
	return sandbox.state === WorkloadState.Stopped ? null : STOP_TO_CHANGE_REASON;
});
</script>

<SandboxPageFrame page={SandboxPage.Environment}>
	<SectionCard
		title="Environment variables"
		description="Set when the sandbox was created. They can't be changed afterwards."
		body="flush"
	>
		<SettingsRows>
			{#each variables as [name, value] (name)}
				<SettingsCopyRow
					label={name}
					{value}
					copyLabel={`Copy ${name}`}
					concealable
				/>
			{:else}
				<SettingsNote>
					<p class="text-(--text-muted) text-sm">No environment variables</p>
				</SettingsNote>
			{/each}
		</SettingsRows>
	</SectionCard>
	{#if detail.canReadSecrets}
		{#if bindingsQuery.data && secretsQuery.data}
			{#if failedQuery.isError}
				<RefreshNotice
					message="Could not refresh the secrets. They may be out of date."
					retrying={failedQuery.isFetching}
					onRetry={failedQuery.refetch}
				/>
			{/if}
			<SandboxSecretsCard
				{sandbox}
				bindingSet={bindingsQuery.data}
				secrets={secretsQuery.data}
				canWrite={detail.canUseSecrets}
				{blockedReason}
			/>
		{:else}
			<QueryFeedbackState
				query={failedQuery}
				errorMessage="Couldn't load the secret variables"
				loadingMessage="Loading the secret variables"
			/>
		{/if}
	{/if}
</SandboxPageFrame>
