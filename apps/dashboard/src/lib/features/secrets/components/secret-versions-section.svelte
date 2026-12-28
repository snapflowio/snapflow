<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Secret, SecretVersion } from '@snapflow/api-client';

interface SecretVersionsSectionProps {
	secret: Secret;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	revokeSecretVersionMutationOptions,
	secretVersionsQueryOptions,
} from '#lib/api/secrets.ts';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { revokeVersionCopy } from '#lib/features/secrets/lib/secret-confirm-copy.ts';

let { secret, canWrite }: SecretVersionsSectionProps = $props();

const versionsQuery = createQuery(() => secretVersionsQueryOptions(secret.id));
const revocation = createMutation(() => revokeSecretVersionMutationOptions());

function confirmRevoke(version: SecretVersion): void {
	void confirm({
		...revokeVersionCopy(version),
		tone: ConfirmTone.Danger,
		action: () => revocation.mutateAsync({ secret, version }),
	});
}
</script>

{#snippet versionRow(version: SecretVersion)}
	{const current = $derived(version.version === secret.currentVersion)}
	{const revocable = $derived(canWrite && !current && !version.revokedAt)}
	{#snippet revoke()}
		<Chip
			size="compact"
			aria-label={`Revoke version ${version.version}`}
			onclick={() => confirmRevoke(version)}
		>
			Revoke
		</Chip>
	{/snippet}
	<KeyValueRow
		label={`v${version.version}`}
		action={revocable ? revoke : undefined}
	>
		<span class="inline-flex items-center gap-2">
			<Timestamp value={version.createdAt} />
			{#if current}
				<Badge size="sm" variant="success">Current</Badge>
			{:else if version.revokedAt}
				<Badge size="sm" variant="error">Revoked</Badge>
			{/if}
		</span>
	</KeyValueRow>
{/snippet}

<PanelSection title="Versions">
	{#if versionsQuery.data}
		{#if versionsQuery.isRefetchError}
			<RefreshNotice
				retrying={versionsQuery.isFetching}
				onRetry={versionsQuery.refetch}
			/>
		{/if}
		<KeyValueList framed={false} label="Secret versions">
			{#each versionsQuery.data as version (version.id)}
				{@render versionRow(version)}
			{/each}
		</KeyValueList>
	{:else}
		<QueryFeedbackState
			query={versionsQuery}
			errorMessage="Couldn't load the versions"
			loadingMessage="Loading the versions"
		/>
	{/if}
</PanelSection>
