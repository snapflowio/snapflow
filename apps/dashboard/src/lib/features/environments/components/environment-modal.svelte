<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';
import {
	EnvironmentModalMode,
	type EnvironmentModalState,
} from '#lib/features/environments/lib/environment-modal-state.ts';

const environmentFormSchema = z.object({
	name: z.string().trim().min(1, 'Environment name is required'),
	description: z.string(),
});

const MODAL_COPY = {
	[EnvironmentModalMode.Create]: {
		title: 'Create environment',
		description: null,
		submit: 'Create environment',
	},
	[EnvironmentModalMode.Edit]: {
		title: 'Update environment',
		description: null,
		submit: 'Update environment',
	},
	[EnvironmentModalMode.Duplicate]: {
		title: 'Duplicate environment',
		description:
			'Copies the variables and the deploy target. Services and sandboxes are not copied.',
		submit: 'Duplicate environment',
	},
} as const;

interface EnvironmentModalProps {
	projectId: string;
	state: EnvironmentModalState;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createEnvironmentMutationOptions,
	duplicateEnvironmentMutationOptions,
	updateEnvironmentMutationOptions,
} from '#lib/api/environments.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { environmentHref } from '#lib/features/environments/lib/environment-routes.ts';
import { goto } from '$app/navigation';

let { projectId, state }: EnvironmentModalProps = $props();

const modal = useModal();

const createEnvironment = createMutation(() =>
	createEnvironmentMutationOptions()
);
const updateEnvironment = createMutation(() =>
	updateEnvironmentMutationOptions()
);
const duplicateEnvironment = createMutation(() =>
	duplicateEnvironmentMutationOptions()
);
const copy = $derived(MODAL_COPY[state.mode]);

function initialValues(initial: EnvironmentModalState) {
	if (initial.mode === EnvironmentModalMode.Create) {
		return { name: '', description: '' };
	}
	const { environment } = initial;
	return {
		name:
			initial.mode === EnvironmentModalMode.Duplicate
				? initial.name
				: environment.name,
		description: environment.description ?? '',
	};
}

async function save(name: string, description: string): Promise<void> {
	const optionalDescription = description || undefined;
	switch (state.mode) {
		case EnvironmentModalMode.Create:
			await createEnvironment.mutateAsync({
				projectId,
				name,
				description: optionalDescription,
			});
			modal.settle();
			return;
		case EnvironmentModalMode.Edit:
			await updateEnvironment.mutateAsync({
				environment: state.environment,
				body: { name, description },
			});
			modal.settle();
			return;
		case EnvironmentModalMode.Duplicate: {
			const created = await duplicateEnvironment.mutateAsync({
				environment: state.environment,
				body: { name, description: optionalDescription },
			});
			modal.settle();
			await goto(environmentHref(created.projectId, created.id));
		}
	}
}

const form = createAppForm(() => ({
	defaultValues: initialValues(state),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: environmentFormSchema },
	onSubmit: ({ value }) =>
		submitMutation(() => save(value.name.trim(), value.description.trim())),
}));
const isDefaultValue = form.useSelector(
	(formState) => formState.isDefaultValue
);
const submitting = form.useSelector((formState) => formState.isSubmitting);
modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefaultValue.current,
});
</script>

<ModalHeader>{copy.title}</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			{#if copy.description}
				<p class="text-(--text-muted) text-sm">{copy.description}</p>
			{/if}
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						label="Name"
						placeholder="Environment name"
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="description">
				{#snippet children(field)}
					<field.TextareaField
						label="Description (optional)"
						placeholder="Environment description"
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>{copy.submit}</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
