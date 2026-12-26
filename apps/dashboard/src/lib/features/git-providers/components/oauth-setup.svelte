<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { gitOauthApplicationQueryOptions } from '#lib/api/git-providers.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import Label from '#lib/components/ui/label.svelte';
import {
	OAUTH_PROVIDER_SPECS,
	type OauthProviderType,
} from '#lib/features/git-providers/lib/git-provider-types.ts';

let { type }: { type: OauthProviderType } = $props();

const redirectId = $props.id();
const query = createQuery(() => gitOauthApplicationQueryOptions());
</script>

<div
	class="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-surface-3 p-4"
>
	<p class="text-pretty text-(--text-muted) text-sm">
		{OAUTH_PROVIDER_SPECS[type].setup}
	</p>
	<QueryView
		{query}
		errorMessage={query.error?.message ?? "Couldn't load the redirect URL"}
		loadingMessage="Loading the redirect URL"
		variant="inline"
	>
		{#snippet children({ redirectUri, scopes })}
			<div class="flex flex-col gap-2">
				<Label for={redirectId}>Redirect URL</Label>
				<ChipCopyInput
					id={redirectId}
					value={redirectUri}
					copyLabel="Copy redirect URL"
				/>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<span class="font-medium text-(--text-primary) text-sm">Scopes</span>
				{#each scopes[type] as scope (scope)}
					<Badge size="sm" class="font-mono">{scope}</Badge>
				{/each}
			</div>
		{/snippet}
	</QueryView>
</div>
