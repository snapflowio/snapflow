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

interface LastDeployedCommitProps {
	commit: string;
	type: GitProviderType | null;
	provider?: GitProvider;
	repository?: string;
}
</script>

<script lang="ts">
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import {
	commitHref,
	shortCommit,
} from '#lib/features/git-sources/lib/git-source.ts';

let { commit, type, provider, repository }: LastDeployedCommitProps = $props();

const href = $derived(
	type && provider && repository
		? commitHref(type, `${provider.url}/${repository}`, commit)
		: undefined
);
</script>

<SettingsRow label="Last deployed commit">
	<CopyableText
		value={commit}
		display={shortCommit(commit)}
		label="Copy commit"
	/>
	{#if href}
		<a
			{href}
			target="_blank"
			rel="noopener noreferrer"
			class="rounded-sm text-link outline-none focus-visible:focus-ring"
		>
			View commit
		</a>
	{/if}
</SettingsRow>
