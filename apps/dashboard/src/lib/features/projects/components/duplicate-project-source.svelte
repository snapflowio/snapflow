<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DUPLICATE_TITLE = 'Duplicate project';

interface DuplicateProjectSourceProps {
	projectId: string;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { projectQueryOptions } from '#lib/api/projects.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { defaultEnvironment } from '#lib/features/environments/lib/environment-routes.ts';
import DuplicateProjectModal from './duplicate-project-modal.svelte';

let { projectId }: DuplicateProjectSourceProps = $props();

const sourceQuery = createQuery(() => projectQueryOptions(projectId));
const environments = $derived(sourceQuery.data?.environments);
const sourceEnvironment = $derived(
	environments ? defaultEnvironment(environments) : undefined
);
</script>

{#if environments && sourceEnvironment}
	<DuplicateProjectModal
		{projectId}
		sourceEnvironmentId={sourceEnvironment.id}
		{environments}
	/>
{:else}
	<ModalHeader>{DUPLICATE_TITLE}</ModalHeader>
	<ModalBody>
		<QueryFeedbackState
			query={sourceQuery}
			errorMessage="Couldn't load the project"
			loadingMessage="Loading the project"
		/>
	</ModalBody>
	<ModalFooter />
{/if}
