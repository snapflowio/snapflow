<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application } from '@snapflow/api-client';

interface RepositoryDockerfileHintProps {
	application: Application;
	onUse: () => void;
}

const PATH_SEPARATOR = '/';
const CURRENT_DIRECTORY = '.';

function repositoryPath(buildPath: string): string {
	return buildPath
		.split(PATH_SEPARATOR)
		.filter((segment) => segment !== '' && segment !== CURRENT_DIRECTORY)
		.join(PATH_SEPARATOR);
}
</script>

<script lang="ts">
import { RepositoryEntryType } from '@snapflow/api-client';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { createQuery } from '@tanstack/svelte-query';
import { repositoryDirectoryQueryOptions } from '#lib/api/services/repository.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { isGitProviderSource } from '#lib/features/git-sources/lib/git-source.ts';

let { application, onUse }: RepositoryDockerfileHintProps = $props();

const source = $derived(
	isGitProviderSource(application.sourceType)
		? application[application.sourceType]
		: null
);
const directory = createQuery(() => ({
	...repositoryDirectoryQueryOptions(
		application.id,
		repositoryPath(source?.buildPath ?? '')
	),
	enabled: source !== null,
}));
const hasDockerfile = $derived(
	directory.data?.entries.some(
		({ name, type }) =>
			type === RepositoryEntryType.File &&
			name === APPLICATION_DEFAULTS.DOCKERFILE
	)
);
</script>

{#if source && hasDockerfile}
	<Notice
		announce={false}
		title="Your repository has a Dockerfile"
		description="Use it to build the image exactly as you defined it."
	>
		{#snippet action()}
			<Chip variant="secondary" size="compact" onclick={onUse}>
				Use the Dockerfile
			</Chip>
		{/snippet}
	</Notice>
{/if}
