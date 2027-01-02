<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type CreateServiceMount,
	type ServiceMount,
	ServiceMountType,
} from '@snapflow/api-client';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import FileText from '~icons/keyline-icons/file-text-two-tone';
import HardDrive from '~icons/keyline-icons/hard-drive-two-tone';

interface ServiceMountModalProps {
	detail: ServiceDetail;
	mount: ServiceMount | null;
}

const MountStep = {
	Choice: 'choice',
	Fields: 'fields',
} as const;

type MountStep = (typeof MountStep)[keyof typeof MountStep];

const TYPE_CHOICES = [
	{
		value: ServiceMountType.Volume,
		title: 'Volume mount',
		meta: 'Keep a directory on the data volume',
		icon: HardDrive,
	},
	{
		value: ServiceMountType.File,
		title: 'File mount',
		meta: 'Write a file with your content',
		icon: FileText,
	},
] as const;

const CREATE_TITLES = {
	[ServiceMountType.Volume]: 'Add volume mount',
	[ServiceMountType.File]: 'Add file mount',
} as const satisfies Record<ServiceMountType, string>;
const CHOICE_TITLE = 'Add volume or mount';
const UPDATE_TITLE = 'Update mount';
const CONTENT_ROWS = 10;
const CONTENT_PLACEHOLDER = 'NODE_ENV=production\nPORT=3000';
const CONTENT_HIDDEN =
	'Reading this content needs the env_vars read permission. It stays as it is.';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import {
	createServiceMountMutationOptions,
	updateServiceMountMutationOptions,
} from '#lib/api/services/mounts.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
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
import ComposeServiceField from '#lib/features/services/components/compose-service-field.svelte';
import { serviceMountFormSchema } from '#lib/features/services/lib/forms/advanced-forms.ts';
import { composeServiceNameValue } from '#lib/features/services/lib/forms/compose-service-name.ts';

let { detail, mount }: ServiceMountModalProps = $props();

const modal = useModal();

const create = createMutation(() =>
	createServiceMountMutationOptions(detail.serviceId)
);
const update = createMutation(() => updateServiceMountMutationOptions());

const steps = new ModalSteps<MountStep>(
	untrack(() => mount) ? MountStep.Fields : MountStep.Choice
);
const chosen = $derived(steps.current === MountStep.Fields);

const contentHidden = $derived(
	mount?.type === ServiceMountType.File && mount.content === null
);

const form = createAppForm(() => ({
	defaultValues: {
		type: mount?.type ?? ServiceMountType.Volume,
		serviceName: composeServiceNameValue(detail, mount?.serviceName),
		volumeName: mount?.volumeName ?? '',
		filePath: mount?.filePath ?? '',
		content: mount?.content ?? '',
		mountPath: mount?.mountPath ?? '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: serviceMountFormSchema },
	onSubmit: async ({ value }) => {
		const mountPath = value.mountPath.trim();
		const serviceName = value.serviceName ?? undefined;
		const body: CreateServiceMount =
			value.type === ServiceMountType.Volume
				? {
						type: value.type,
						volumeName: value.volumeName.trim(),
						mountPath,
						serviceName,
					}
				: {
						type: value.type,
						filePath: value.filePath.trim(),
						...(!contentHidden && { content: value.content }),
						mountPath,
						serviceName,
					};
		const saved = await submitMutation(() =>
			mount
				? update.mutateAsync({
						mount,
						body: contentHidden
							? body
							: { ...body, expectedContent: mount.content },
					})
				: create.mutateAsync(body)
		);
		if (saved) modal.settle();
	},
}));
const type = form.useSelector((state) => state.values.type);
const dirty = form.useSelector((state) => state.isDirty);
const submitting = form.useSelector((state) => state.isSubmitting);
modal.guard({
	pending: () => submitting.current,
	dirty: () => chosen && dirty.current,
});
const title = $derived.by(() => {
	if (mount) return UPDATE_TITLE;
	return chosen ? CREATE_TITLES[type.current] : CHOICE_TITLE;
});

function choose(value: ServiceMountType): void {
	form.setFieldValue('type', value);
	steps.go(MountStep.Fields);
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
					<div class="flex flex-col gap-2">
						{#each TYPE_CHOICES as choice (choice.value)}
							<ModalChoice
								icon={choice.icon}
								title={choice.title}
								meta={choice.meta}
								onSelect={() => choose(choice.value)}
							/>
						{/each}
					</div>
				{:else}
					{#if detail.isCompose}
						<form.AppField name="serviceName">
							{#snippet children()}
								<ComposeServiceField
									composeId={detail.serviceId}
									hint="The container that gets this mount."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if type.current === ServiceMountType.Volume}
						<form.AppField name="volumeName">
							{#snippet children(field)}
								<field.TextField
									label="Volume name"
									placeholder="volume-name"
									autocomplete="off"
									hint={detail.isCompose
										? 'Use the name of a volume in the Compose file to share its data.'
										: 'Mounts with the same name share their data.'}
								/>
							{/snippet}
						</form.AppField>
					{:else}
						<form.AppField name="content">
							{#snippet children(field)}
								<field.TextareaField
									label="Content"
									monospace
									rows={CONTENT_ROWS}
									disabled={contentHidden}
									placeholder={contentHidden ? undefined : CONTENT_PLACEHOLDER}
									hint={contentHidden ? CONTENT_HIDDEN : undefined}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="filePath">
							{#snippet children(field)}
								<field.TextField
									label="File path"
									placeholder="config/app.toml"
									autocomplete="off"
									hint="A relative name, unique for each service."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="mountPath">
						{#snippet children(field)}
							<field.TextField
								label="Mount path (in the container)"
								monospace
								placeholder="/app/data"
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if !chosen}
			<ModalFooter />
		{:else if mount}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>Update mount</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={submitting.current}
						onclick={steps.back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton>Add mount</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
