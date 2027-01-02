<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ProjectSummary } from '@snapflow/api-client';
import { projectNameField } from '@snapflow/schemas/project/schemas/project-fields.schema';
import * as z from 'zod';

const projectFormSchema = z.object({
	name: projectNameField,
	description: z.string(),
	tagIds: z.array(z.string()),
});

interface ProjectModalProps {
	project: ProjectSummary | null;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	createProjectMutationOptions,
	updateProjectMutationOptions,
} from '#lib/api/projects.ts';
import { tagsQueryOptions } from '#lib/api/tags.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	defaultEnvironment,
	environmentHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { goto } from '$app/navigation';

let { project }: ProjectModalProps = $props();

const modal = useModal();

const createProject = createMutation(() => createProjectMutationOptions());
const updateProject = createMutation(() => updateProjectMutationOptions());
const tagsQuery = createQuery(() => tagsQueryOptions());
const tagOptions = $derived(
	(tagsQuery.data ?? []).map((tag) => ({ label: tag.name, value: tag.id }))
);
const title = $derived(project ? 'Update project' : 'New project');

const form = createAppForm(() => ({
	defaultValues: {
		name: project?.name ?? '',
		description: project?.description ?? '',
		tagIds: project?.tags.map((tag) => tag.id) ?? [],
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: projectFormSchema },
	onSubmit: async ({ value }) => {
		const body = {
			name: value.name.trim(),
			description: value.description.trim(),
			tagIds: value.tagIds,
		};
		await submitMutation(async () => {
			if (project) {
				await updateProject.mutateAsync({ project, body });
				modal.settle();
				return;
			}
			const created = await createProject.mutateAsync(body);
			modal.settle();
			const environment = defaultEnvironment(created.environments);
			if (environment) await goto(environmentHref(created.id, environment.id));
		});
	},
}));

const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefaultValue.current,
});
</script>

<ModalHeader>{title}</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						label="Name"
						placeholder="Vandelay Industries"
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="description">
				{#snippet children(field)}
					<field.TextareaField
						label="Description (optional)"
						placeholder="What this project runs"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="tagIds">
				{#snippet children(field)}
					<field.MultiSelectField
						label="Tags (optional)"
						options={tagOptions}
						placeholder="Select tags"
						emptyLabel="No tags yet"
						searchable
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton
					>{project ? 'Update project' : 'Create project'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
