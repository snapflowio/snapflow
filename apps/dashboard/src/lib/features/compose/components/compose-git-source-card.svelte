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
import type { ComposeSourceCardProps } from '#lib/features/compose/lib/compose-source.ts';

interface ComposeGitSourceCardProps extends ComposeSourceCardProps {
	provider: GitProviderType | null;
}
</script>

<script lang="ts">
import { COMPOSE_DEFAULTS } from '@snapflow/schemas/compose/constants/compose.constants';
import { composePathField } from '@snapflow/schemas/compose/fields/compose-source.field';
import { createMutation } from '@tanstack/svelte-query';
import {
	disconnectComposeGitSourceMutationOptions,
	saveComposeGitProviderSourceMutationOptions,
	saveComposeGitSourceMutationOptions,
} from '#lib/api/compose.ts';
import GitSourceCard from '#lib/features/git-sources/components/git-source-card.svelte';
import {
	type GitSourceSubmission,
	gitProviderSourceBody,
	gitSourceBody,
} from '#lib/features/git-sources/lib/git-source-form.ts';

let { compose, provider, ...card }: ComposeGitSourceCardProps = $props();

const saveRemote = createMutation(() =>
	saveComposeGitSourceMutationOptions(compose.id)
);
const saveRepository = createMutation(() =>
	saveComposeGitProviderSourceMutationOptions(compose.id)
);
const disconnect = createMutation(() =>
	disconnectComposeGitSourceMutationOptions(compose.id)
);

function save({ provider: type, values }: GitSourceSubmission) {
	const composePath = values.path;
	return type
		? saveRepository.mutateAsync({
				provider: type,
				body: { ...gitProviderSourceBody(values), composePath },
			})
		: saveRemote.mutateAsync({ ...gitSourceBody(values), composePath });
}
</script>

<GitSourceCard
	{...card}
	service={compose}
	{provider}
	path={{
		label: 'Compose path',
		hint: 'The Compose file inside the repository, such as ./deploy/compose.yml.',
		fallback: COMPOSE_DEFAULTS.COMPOSE_PATH,
		field: composePathField,
		saved: compose.composePath,
	}}
	onSave={save}
	{disconnect}
/>
