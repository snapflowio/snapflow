<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { projectNameField } from '@snapflow/schemas/project/schemas/project-fields.schema';
import * as z from 'zod';
import { addFieldIssue } from '#lib/components/form/field-issues.ts';
import {
	type SelectableEnvironment,
	ServiceSelection,
} from '#lib/features/projects/state/service-selection.svelte.ts';
import FolderPlus from '~icons/keyline-icons/folder-plus-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';

const DuplicateTarget = {
	NewProject: 'new-project',
	ExistingEnvironment: 'existing-environment',
} as const;

type DuplicateTarget = (typeof DuplicateTarget)[keyof typeof DuplicateTarget];

const DUPLICATE_TARGET_CHOICES = [
	{
		value: DuplicateTarget.NewProject,
		title: 'New project',
		meta: 'Copy into a new project',
		icon: FolderPlus,
	},
	{
		value: DuplicateTarget.ExistingEnvironment,
		title: 'Existing environment',
		meta: 'In this or another project. A taken name becomes "<name> (copy)"',
		icon: Layers,
	},
] as const;

const TARGET_TITLES = {
	[DuplicateTarget.NewProject]: 'New project',
	[DuplicateTarget.ExistingEnvironment]: 'Existing environment',
} as const satisfies Record<DuplicateTarget, string>;

const SERVICES_COPY = {
	title: 'Duplicate services',
	description: 'Choose where to duplicate the selected services.',
} as const;
const PROJECT_COPY = {
	title: 'Duplicate project',
	description:
		'Copies the services of one environment. Other environments and shared variables are not copied.',
} as const;

const environmentField = z.string().min(1, 'Choose an environment');

const duplicateFormSchema = z
	.object({
		target: z.enum(DuplicateTarget),
		sourceEnvironmentId: z.string(),
		targetProjectId: z.string(),
		targetEnvironmentId: z.string(),
		name: z.string(),
		description: z.string(),
	})
	.superRefine(({ target, targetEnvironmentId, name }, context) => {
		if (target === DuplicateTarget.NewProject) {
			addFieldIssue(context, 'name', projectNameField, name);
		} else {
			addFieldIssue(
				context,
				'targetEnvironmentId',
				environmentField,
				targetEnvironmentId
			);
		}
	});

const NO_SERVICES_REASON = 'Select at least one service';

const DuplicateStep = {
	Target: 'target',
	Details: 'details',
} as const;

type DuplicateStep = (typeof DuplicateStep)[keyof typeof DuplicateStep];

interface DuplicateProjectModalProps {
	projectId: string;
	sourceEnvironmentId: string;
	environments: readonly SelectableEnvironment[];
	selectedServiceIds?: readonly string[];
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { duplicateProjectMutationOptions } from '#lib/api/projects.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { firstFieldError } from '#lib/components/form/field-errors.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import EnvironmentTargetFields from '#lib/features/environments/components/environment-target-fields.svelte';
import { environmentHref } from '#lib/features/environments/lib/environment-routes.ts';
import ServiceSelectionField from '#lib/features/projects/components/service-selection-field.svelte';
import { goto } from '$app/navigation';

let {
	projectId,
	sourceEnvironmentId,
	environments,
	selectedServiceIds,
}: DuplicateProjectModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<DuplicateStep>(DuplicateStep.Target);
const copy = $derived(selectedServiceIds ? SERVICES_COPY : PROJECT_COPY);
const environmentOptions = $derived(
	environments.map(({ id, name }) => ({ value: id, label: name }))
);
const duplicate = createMutation(() => duplicateProjectMutationOptions());

const form = createAppForm(() => ({
	defaultValues: {
		target: DuplicateTarget.NewProject as DuplicateTarget,
		sourceEnvironmentId,
		targetProjectId: projectId,
		targetEnvironmentId: sourceEnvironmentId,
		name: '',
		description: '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: duplicateFormSchema },
	onSubmit: async ({ value }) => {
		const targetEnvironmentId =
			value.target === DuplicateTarget.ExistingEnvironment
				? value.targetEnvironmentId
				: null;
		const { serviceIds } = selection;
		await submitMutation(async () => {
			const environment = await duplicate.mutateAsync({
				project: { id: projectId },
				body: {
					sourceEnvironmentId: value.sourceEnvironmentId,
					name: value.name.trim(),
					description: value.description.trim() || undefined,
					includeServices: serviceIds.length > 0,
					selectedServices: serviceIds.map((id) => ({ id })),
					targetEnvironmentId,
				},
			});
			modal.settle();
			if (environment.id !== value.sourceEnvironmentId) {
				await goto(environmentHref(environment.projectId, environment.id));
			}
		});
	},
}));

const target = form.useSelector((state) => state.values.target);
const source = form.useSelector((state) => state.values.sourceEnvironmentId);
const targetProjectId = form.useSelector(
	(state) => state.values.targetProjectId
);
const selection = new ServiceSelection(
	() => environments.filter(({ id }) => id === source.current),
	() => selectedServiceIds
);
const chosen = $derived(steps.current === DuplicateStep.Details);
const title = $derived(chosen ? TARGET_TITLES[target.current] : copy.title);
const dirty = form.useSelector((state) => state.isDirty);
const submitting = form.useSelector((state) => state.isSubmitting);
const nothingToCopy = $derived(
	target.current === DuplicateTarget.ExistingEnvironment &&
		selection.ready &&
		selection.serviceIds.length === 0
);

modal.guard({
	pending: () => submitting.current,
	dirty: () => chosen && dirty.current,
});

function choose(value: DuplicateTarget): void {
	form.setFieldValue('target', value);
	steps.go(DuplicateStep.Details);
}
</script>

<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if !chosen}
					<p class="text-pretty text-(--text-muted) text-sm">
						{copy.description}
					</p>
					<div class="flex flex-col gap-2">
						{#each DUPLICATE_TARGET_CHOICES as choice (choice.value)}
							<ModalChoice
								icon={choice.icon}
								title={choice.title}
								meta={choice.meta}
								onSelect={() => choose(choice.value)}
							/>
						{/each}
					</div>
				{:else}
					{#if target.current === DuplicateTarget.NewProject}
						<form.AppField name="name">
							{#snippet children(field)}
								<field.TextField
									label="Name"
									placeholder="New project name"
									autocomplete="off"
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="description">
							{#snippet children(field)}
								<field.TextField
									label="Description (optional)"
									placeholder="Project description"
									autocomplete="off"
								/>
							{/snippet}
						</form.AppField>
					{:else}
						<form.Field name="targetEnvironmentId">
							{#snippet children(field)}
								<EnvironmentTargetFields
									projectId={targetProjectId.current}
									environmentId={field.state.value}
									error={firstFieldError(field.state.meta.errors)}
									onChange={(changed) => {
										form.setFieldValue('targetProjectId', changed.projectId);
										field.handleChange(changed.environmentId);
									}}
								/>
							{/snippet}
						</form.Field>
					{/if}
					{#if environmentOptions.length > 1}
						<form.AppField name="sourceEnvironmentId">
							{#snippet children(field)}
								<field.SelectField
									label="Environment to copy"
									options={environmentOptions}
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<ServiceSelectionField label="Services to duplicate" {selection} />
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if chosen}
			<ModalFooter>
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={modal.pending}
						onclick={steps.back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton
						disabled={!selection.ready}
						disabledReason={nothingToCopy ? NO_SERVICES_REASON : undefined}
					>
						{copy.title}
					</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter />
		{/if}
	</form.AppForm>
</form>
