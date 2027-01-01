<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Service } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface MoveServicesModalProps extends ModalResult<readonly string[]> {
	services: readonly Service[];
	currentEnvironmentId: string;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { tick } from 'svelte';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import { allProjectsQueryOptions } from '#lib/api/projects.ts';
import { moveServicesMutationOptions } from '#lib/api/services/services.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import EnvironmentTargetFields, {
	type EnvironmentTarget,
} from '#lib/features/environments/components/environment-target-fields.svelte';
import { pluralize } from '#lib/utils/text.ts';
import FolderArrowRight from '~icons/keyline-icons/folder-arrow-right-two-tone';

let { services, currentEnvironmentId }: MoveServicesModalProps = $props();

const modal = useModal<readonly string[]>();

let target = $state<EnvironmentTarget>({ projectId: '', environmentId: '' });

const projectsQuery = createQuery(() => allProjectsQueryOptions());
const move = createMutation(() => moveServicesMutationOptions());

const servicesLabel = $derived(pluralize(services.length, 'service'));

async function submit(): Promise<void> {
	const environmentId = target.environmentId;
	if (!environmentId) return;
	const settled = await modal.run(
		() => move.mutateAsync({ services, environmentId }),
		null
	);
	if (!settled) return;
	modal.settle(settled.failed.map(({ item }) => item.id));
	void tick().then(() =>
		toastSettled(
			settled,
			`${pluralize(settled.succeeded.length, 'service')} moved`
		)
	);
}
</script>

<ModalHeader>Move services</ModalHeader>
<ModalBody>
	<p class="text-(--text-muted) text-sm">
		Moves {servicesLabel}. Running services on another machine are redeployed.
	</p>
	{#if projectsQuery.data?.length === 0}
		<EmptyState
			icon={FolderArrowRight}
			title="No other projects"
			description="Create a project first."
		/>
	{:else}
		<EnvironmentTargetFields
			{...target}
			projectLabel="Target project"
			environmentLabel="Target environment"
			excludedEnvironmentId={currentEnvironmentId}
			onChange={(changed) => {
				target = changed;
			}}
		/>
	{/if}
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			disabled={!target.environmentId}
			onclick={() => void submit()}
		>
			Move services
		</Chip>
	{/snippet}
</ModalFooter>
