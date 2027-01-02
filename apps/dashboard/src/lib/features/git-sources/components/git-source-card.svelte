<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { GitProviderType } from '@snapflow/api-client';
import type { CreateMutationResult } from '@tanstack/svelte-query';
import type { Snippet } from 'svelte';
import type { GitSourceService } from '#lib/features/git-sources/lib/git-source.ts';
import type {
	GitSourcePath,
	GitSourceSubmission,
} from '#lib/features/git-sources/lib/git-source-form.ts';

interface GitSourceCardProps {
	service: GitSourceService;
	provider: GitProviderType | null;
	path: GitSourcePath;
	canWrite: boolean;
	active: boolean;
	picker: Snippet;
	note: string;
	onSave: (submission: GitSourceSubmission) => Promise<unknown>;
	disconnect: CreateMutationResult<unknown, Error, void>;
}
</script>

<script lang="ts">
import { ApplicationSourceType } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { gitProvidersQueryOptions } from '#lib/api/git-providers.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import FormCard from '#lib/components/form/form-card.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { createGitSourceForm } from '#lib/features/git-sources/state/git-source-form.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import GitCheckoutFields from './git-checkout-fields.svelte';
import GitProvidersEmpty from './git-providers-empty.svelte';
import GitRemoteFields from './git-remote-fields.svelte';
import GitRepositoryFields from './git-repository-fields.svelte';
import LastDeployedCommit from './last-deployed-commit.svelte';

let {
	service,
	provider: type,
	path,
	canWrite,
	active,
	picker,
	note,
	onSave,
	disconnect,
}: GitSourceCardProps = $props();

const permission = getOrganizationPermission();
const canReadProviders = $derived(permission.can({ git_providers: ['read'] }));
const providersQuery = createQuery(() => ({
	...gitProvidersQueryOptions(),
	enabled: type !== null && canReadProviders,
}));
const providers = $derived(
	(providersQuery.data ?? []).filter((provider) => provider.type === type)
);
const connected = $derived(providers.filter((provider) => provider.connected));
const saved = $derived(service[type ?? ApplicationSourceType.Git] !== null);
const savedProvider = $derived(
	providers.find(({ id }) => type && id === service[type]?.gitProviderId)
);
const loading = $derived(
	type !== null && canReadProviders && providersQuery.data === undefined
);
const empty = $derived(type !== null && providers.length === 0 && !saved);

const form = createGitSourceForm(() => ({
	service,
	provider: type,
	path,
	onlyProviderId: connected.length === 1 ? (connected[0]?.id ?? '') : '',
	save: onSave,
}));

const values = form.useSelector((state) => state.values);

function confirmDisconnect(): void {
	void confirm({
		title: 'Disconnect git',
		text: [
			'This removes every saved git repository from ',
			{ text: service.name, bold: true },
			'. The running version stays up, and you choose a source again before the next deploy.',
		],
		confirmLabel: 'Disconnect git',
		tone: ConfirmTone.Danger,
		action: () => disconnect.mutateAsync(),
	});
}
</script>

{#snippet actions()}
	<Chip variant="ghost" size="compact" onclick={confirmDisconnect}>
		Disconnect
	</Chip>
{/snippet}

<form.AppForm>
	<FormCard
		title="Source"
		description="Where the files of this service come from."
		tabs={picker}
		actions={saved && canWrite ? actions : undefined}
		footerNote={empty ? undefined : note}
		canSave={canWrite && !loading && !empty}
		saveUnchanged={!active}
		onsubmit={formSubmitHandler(form)}
	>
		{#if loading || empty}
			<SettingsRows>
				<SettingsNote>
					{#if loading}
						<QueryFeedbackState
							query={providersQuery}
							errorMessage="Couldn't load git providers"
							loadingMessage="Loading git providers"
						/>
					{:else if type}
						<GitProvidersEmpty {type} />
					{/if}
				</SettingsNote>
			</SettingsRows>
		{:else}
			<SettingsRows>
				{#if type && providersQuery.isRefetchError}
					<RefreshNotice
						retrying={providersQuery.isFetching}
						onRetry={providersQuery.refetch}
					/>
				{/if}
				{#if active && service.lastSourceRevision}
					<LastDeployedCommit
						commit={service.lastSourceRevision}
						{type}
						provider={savedProvider}
						repository={type ? service[type]?.repository : undefined}
					/>
				{/if}
				{#if type}
					<GitRepositoryFields
						{form}
						values={values.current}
						{type}
						{providers}
					/>
				{:else}
					<GitRemoteFields {form} values={values.current} />
				{/if}
			</SettingsRows>
			<SettingsRows title="Checkout">
				<GitCheckoutFields {form} {path} />
			</SettingsRows>
		{/if}
	</FormCard>
</form.AppForm>
