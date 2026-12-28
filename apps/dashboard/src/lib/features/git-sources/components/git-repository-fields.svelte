<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { GitProvider, GitProviderType } from '@snapflow/api-client';
import type { GitSourceFormValues } from '#lib/features/git-sources/lib/git-source-form.ts';
import type { GitSourceForm } from '#lib/features/git-sources/state/git-source-form.svelte.ts';

interface GitRepositoryFieldsProps {
	form: GitSourceForm;
	values: GitSourceFormValues;
	type: GitProviderType;
	providers: readonly GitProvider[];
}
</script>

<script lang="ts">
import { createInfiniteQuery } from '@tanstack/svelte-query';
import {
	gitBranchesInfiniteOptions,
	gitRepositoriesInfiniteOptions,
} from '#lib/api/git-providers.ts';
import { SearchSelect } from '#lib/components/form/search-select.svelte.ts';
import SearchSelectField from '#lib/components/form/search-select-field.svelte';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { GIT_PROVIDER_LABEL } from '#lib/features/git-providers/lib/git-provider-types.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

let { form, values, type, providers }: GitRepositoryFieldsProps = $props();

const provider = $derived(
	providers.find(({ id }) => id === values.gitProviderId)
);
const readable = $derived(provider?.connected ?? false);
const providerOptions = $derived(
	providers.map(({ id, name, account, connected }) => ({
		value: id,
		label: name,
		description: connected ? (account ?? undefined) : 'Not connected',
	}))
);

const repositorySelect = new SearchSelect();
const repositoriesQuery = createInfiniteQuery(() => ({
	...gitRepositoriesInfiniteOptions(
		values.gitProviderId,
		repositorySelect.term
	),
	enabled: repositorySelect.open && readable,
}));
const repositories = $derived(
	repositoriesQuery.data?.pages.flatMap(({ items }) => items) ?? []
);

const branchSelect = new SearchSelect();
const branchesQuery = createInfiniteQuery(() => ({
	...gitBranchesInfiniteOptions(
		values.gitProviderId,
		values.repository,
		branchSelect.term
	),
	enabled: branchSelect.open && readable && values.repository !== '',
}));
const branches = $derived(
	branchesQuery.data?.pages.flatMap(({ items }) => items) ?? []
);

function chooseRepository(fullName: string): void {
	const chosen = repositories.find((item) => item.fullName === fullName);
	form.setFieldValue('branch', chosen?.defaultBranch ?? '');
}
</script>

{#snippet repositoryLink()}
	{#if provider && values.repository}
		<a
			href={`${provider.url}/${values.repository}`}
			target="_blank"
			rel="noopener noreferrer"
			class="rounded-sm text-link outline-none focus-visible:focus-ring"
		>
			View repository
		</a>
	{/if}
{/snippet}

{#snippet settingsLink()}
	<a
		href={resolvePath(Path.SETTINGS_GIT_PROVIDERS)}
		class="rounded-sm text-link outline-none focus-visible:focus-ring"
	>
		Manage git providers
	</a>
{/snippet}

{#if values.gitProviderId && !provider}
	<SettingsNote>
		<Notice
			tone="warning"
			title={`You can't use the saved ${GIT_PROVIDER_LABEL[type]} account.`}
			description="It was deleted, or it isn't shared with you. Choose another account to change this source."
		/>
	</SettingsNote>
{:else if provider && !provider.connected}
	<SettingsNote>
		<Notice
			tone="warning"
			title={`${provider.name} is not connected.`}
			description="Connect it under Git providers to list its repositories."
		/>
	</SettingsNote>
{/if}
<form.AppField
	name="gitProviderId"
	listeners={{ onChange: () => form.setFieldValue('repository', '') }}
>
	{#snippet children(field)}
		<field.SelectField
			label={`${GIT_PROVIDER_LABEL[type]} account`}
			options={providerOptions}
			placeholder="Choose an account"
			hint={settingsLink}
		/>
	{/snippet}
</form.AppField>
<form.AppField
	name="repository"
	listeners={{ onChange: ({ value }) => chooseRepository(value) }}
>
	{#snippet children()}
		<SearchSelectField
			label="Repository"
			placeholder="Choose a repository"
			searchPlaceholder="Search repositories..."
			disabled={!readable}
			select={repositorySelect}
			query={repositoriesQuery}
			hint={provider && values.repository ? repositoryLink : undefined}
			options={repositories.map(({ fullName }) => ({
				value: fullName,
				label: fullName,
			}))}
		/>
	{/snippet}
</form.AppField>
<form.AppField name="branch">
	{#snippet children()}
		<SearchSelectField
			label="Branch"
			placeholder="Choose a branch"
			searchPlaceholder="Search branches..."
			disabled={!readable || values.repository === ''}
			select={branchSelect}
			query={branchesQuery}
			options={branches.map(({ name }) => ({ value: name, label: name }))}
		/>
	{/snippet}
</form.AppField>
