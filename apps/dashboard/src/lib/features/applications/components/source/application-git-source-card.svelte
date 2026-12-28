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
import type { SourceCardProps } from '#lib/features/applications/lib/application-source.ts';

interface ApplicationGitSourceCardProps extends SourceCardProps {
	provider: GitProviderType | null;
}
</script>

<script lang="ts">
import { ApplicationSourceType } from '@snapflow/api-client';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { buildPathField } from '@snapflow/schemas/application/fields/build-setting.field';
import { createMutation } from '@tanstack/svelte-query';
import {
	disconnectGitSourceMutationOptions,
	saveGitProviderSourceMutationOptions,
	saveGitSourceMutationOptions,
} from '#lib/api/applications.ts';
import GitSourceCard from '#lib/features/git-sources/components/git-source-card.svelte';
import {
	type GitSourceSubmission,
	gitProviderSourceBody,
	gitSourceBody,
} from '#lib/features/git-sources/lib/git-source-form.ts';

let { application, provider, ...card }: ApplicationGitSourceCardProps =
	$props();

const saveRemote = createMutation(() =>
	saveGitSourceMutationOptions(application.id)
);
const saveRepository = createMutation(() =>
	saveGitProviderSourceMutationOptions(application.id)
);
const disconnect = createMutation(() =>
	disconnectGitSourceMutationOptions(application.id)
);

function save({ provider: type, values }: GitSourceSubmission) {
	const buildPath = values.path || APPLICATION_DEFAULTS.BUILD_PATH;
	return type
		? saveRepository.mutateAsync({
				provider: type,
				body: { ...gitProviderSourceBody(values), buildPath },
			})
		: saveRemote.mutateAsync({ ...gitSourceBody(values), buildPath });
}
</script>

<GitSourceCard
	{...card}
	service={application}
	{provider}
	path={{
		label: 'Build path',
		hint: 'The directory of the application, such as /apps/web in a monorepo.',
		fallback: APPLICATION_DEFAULTS.BUILD_PATH,
		field: buildPathField,
		saved: application[provider ?? ApplicationSourceType.Git]?.buildPath,
	}}
	onSave={save}
	{disconnect}
/>
