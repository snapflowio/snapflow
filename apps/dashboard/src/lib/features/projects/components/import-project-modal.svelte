<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	ImportedProject,
	ImportProject,
	ProjectImportPreview,
} from '@snapflow/api-client';

interface ReviewedImport {
	body: ImportProject;
	preview: ProjectImportPreview;
}

const ImportStep = {
	File: 'file',
	Review: 'review',
	Result: 'result',
} as const;

type ImportStep = (typeof ImportStep)[keyof typeof ImportStep];

const STEP_TITLES = {
	[ImportStep.File]: 'Import project',
	[ImportStep.Review]: 'Review import',
	[ImportStep.Result]: 'Project imported',
} as const satisfies Record<ImportStep, string>;

const PREVIEW_FAILED = "Couldn't read the project file";
</script>

<script lang="ts">
import { PROJECT_FILE_EXTENSION } from '@snapflow/schemas/project/constants/project-transfer.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { silentSuccessMutation } from '#lib/api/client/mutation-meta.ts';
import {
	importProjectMutationOptions,
	previewProjectImportMutationOptions,
} from '#lib/api/projects.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FileDropField from '#lib/components/form/file-drop-field.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import WarningsNotice from '#lib/components/ui/warnings-notice.svelte';
import { projectHref } from '#lib/features/environments/lib/environment-routes.ts';
import { importProjectFormSchema } from '#lib/features/projects/lib/project-transfer.ts';
import { goto } from '$app/navigation';
import ImportProjectReview from './import-project-review-step.svelte';

const modal = useModal();
const steps = new ModalSteps<ImportStep>(ImportStep.File);
let reviewed = $state.raw<ReviewedImport | null>(null);
let imported = $state.raw<ImportedProject | null>(null);
const previewImport = createMutation(() =>
	previewProjectImportMutationOptions()
);
const importProject = createMutation(() =>
	silentSuccessMutation(importProjectMutationOptions())
);

const form = createAppForm(() => ({
	defaultValues: { file: null as File | null, passphrase: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: importProjectFormSchema },
	onSubmit: async ({ value: { file, passphrase } }) => {
		if (!file) return;
		const preview = await modal.run(async () => {
			const body = { file: await file.text(), passphrase };
			return { body, preview: await previewImport.mutateAsync(body) };
		}, PREVIEW_FAILED);
		if (!preview) return;
		reviewed = preview;
		steps.go(ImportStep.Review);
	},
}));
const dirty = form.useSelector((state) => state.isDirty);
const submitting = form.useSelector((state) => state.isSubmitting);
const title = $derived(STEP_TITLES[steps.current]);
modal.guard({
	pending: () => submitting.current,
	dirty: () => steps.current !== ImportStep.Result && dirty.current,
});

async function open(projectId: string): Promise<void> {
	modal.settle();
	await goto(projectHref(projectId));
}

async function confirm(): Promise<void> {
	const body = reviewed?.body;
	if (!body) return;
	const project = await modal.run(() => importProject.mutateAsync(body), null);
	if (!project) return;
	if (project.warnings.length === 0) {
		await open(project.projectId);
		return;
	}
	imported = project;
	steps.go(ImportStep.Result);
}
</script>

<ModalHeader
	back={steps.current === ImportStep.Review ? steps.back : undefined}
>
	{title}
</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === ImportStep.Result && imported}
					<p class="text-pretty text-(--text-muted) text-sm">
						<span class="font-medium text-(--text-primary)"
							>{imported.projectName}</span
						>
						is ready. Check these points before you deploy it.
					</p>
					<WarningsNotice
						title="Needs your attention."
						warnings={imported.warnings}
					/>
				{:else if steps.current === ImportStep.Review && reviewed}
					<ImportProjectReview preview={reviewed.preview} />
				{:else}
					<p class="text-pretty text-(--text-muted) text-sm">
						Nothing is deployed until you deploy it.
					</p>
					<form.AppField name="file">
						{#snippet children()}
							<FileDropField
								label="Project file"
								accept={PROJECT_FILE_EXTENSION}
								prompt="Drop a project file here"
								hint={`A ${PROJECT_FILE_EXTENSION} file made with Export.`}
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="passphrase">
						{#snippet children(field)}
							<field.TextField
								label="Passphrase"
								secret
								monospace
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === ImportStep.Result && imported}
			{@const { projectId } = imported}
			<ModalFooter cancelLabel="Close">
				{#snippet primary()}
					<Chip variant="primary" onclick={() => open(projectId)}>
						Open project
					</Chip>
				{/snippet}
			</ModalFooter>
		{:else if steps.current === ImportStep.Review}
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
					<Chip
						variant="primary"
						loading={modal.pending}
						onclick={() => void confirm()}
					>
						Import
					</Chip>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>Continue</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
