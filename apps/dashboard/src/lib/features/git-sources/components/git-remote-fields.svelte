<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { GitSourceFormValues } from '#lib/features/git-sources/lib/git-source-form.ts';
import type { GitSourceForm } from '#lib/features/git-sources/state/git-source-form.svelte.ts';

interface GitRemoteFieldsProps {
	form: GitSourceForm;
	values: GitSourceFormValues;
}
</script>

<script lang="ts">
import { createInfiniteQuery, createQuery } from '@tanstack/svelte-query';
import { remoteGitBranchesInfiniteOptions } from '#lib/api/git-providers.ts';
import { sshKeysQueryOptions } from '#lib/api/ssh-keys.ts';
import { SearchSelect } from '#lib/components/form/search-select.svelte.ts';
import SearchSelectField from '#lib/components/form/search-select-field.svelte';
import { isSshRemote } from '#lib/features/git-sources/lib/git-source-form.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

let { form, values }: GitRemoteFieldsProps = $props();

const permission = getOrganizationPermission();
const canReadKeys = $derived(permission.can({ ssh_keys: ['read'] }));
const canListBranches = $derived(
	permission.can({ git_providers: ['read'], ssh_keys: ['read'] })
);
const url = $derived(values.url.trim());
const ssh = $derived(isSshRemote(url));
const sshKeysQuery = createQuery(() => ({
	...sshKeysQueryOptions(),
	enabled: ssh && canReadKeys,
}));
const keyOptions = $derived(
	(sshKeysQuery.data ?? []).map(({ id, name, fingerprint }) => ({
		value: id,
		label: name,
		description: fingerprint,
	}))
);

const branchSelect = new SearchSelect();
const reachable = $derived(url !== '' && (!ssh || values.sshKeyId !== ''));
const branchesQuery = createInfiniteQuery(() => ({
	...remoteGitBranchesInfiniteOptions(
		{ url, sshKeyId: ssh ? values.sshKeyId : undefined },
		branchSelect.term
	),
	enabled: branchSelect.open && reachable,
}));
const branches = $derived(
	branchesQuery.data?.pages.flatMap(({ items }) => items) ?? []
);
</script>

{#snippet keyHint()}
	{#if canReadKeys}
		Add its public key to the git server.
		<a
			href={resolvePath(Path.SETTINGS_SSH_KEYS)}
			class="rounded-sm text-link outline-none focus-visible:focus-ring"
		>
			Manage SSH keys
		</a>
	{:else}
		You don't have access to the SSH keys of this organization.
	{/if}
{/snippet}

<form.AppField name="url">
	{#snippet children(field)}
		<field.TextField
			label="Repository address"
			monospace
			autocomplete="off"
			placeholder="https://github.com/acme/storefront.git"
			hint="Use HTTPS for a public repository, or SSH with a key for a private one."
		/>
	{/snippet}
</form.AppField>
{#if ssh}
	<form.AppField name="sshKeyId">
		{#snippet children(field)}
			<field.SelectField
				label="SSH key"
				options={keyOptions}
				placeholder="Choose an SSH key"
				disabled={!canReadKeys}
				searchable
				hint={keyHint}
			/>
		{/snippet}
	</form.AppField>
{/if}
<form.AppField name="branch">
	{#snippet children(field)}
		{#if canListBranches}
			<SearchSelectField
				label="Branch"
				placeholder="Choose a branch"
				searchPlaceholder="Search branches..."
				disabled={!reachable}
				select={branchSelect}
				query={branchesQuery}
				options={branches.map(({ name }) => ({ value: name, label: name }))}
			/>
		{:else}
			<field.TextField
				label="Branch"
				monospace
				autocomplete="off"
				placeholder="main"
			/>
		{/if}
	{/snippet}
</form.AppField>
