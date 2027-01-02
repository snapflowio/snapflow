<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface ExportProjectModalProps {
	projectId: string;
}

const ExportStep = {
	Services: 'services',
	Passphrase: 'passphrase',
} as const;

type ExportStep = (typeof ExportStep)[keyof typeof ExportStep];

const DESCRIPTION =
	'Saves the project to an encrypted file you can import into any organization.';
const INCLUDED_DESCRIPTION =
	'Includes settings, variables, passwords, files and domains of the selected services, plus all environments and shared variables. Data, deployments, backups, schedules and Git accounts are not included.';
const PASSPHRASE_HINT =
	'Snapflow does not store it, and the file cannot be opened without it.';
const TITLE = 'Export project';
const PASSPHRASE_TITLE = 'Set a passphrase';
const PASSPHRASE_GENERATED = 'Passphrase generated';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	exportProjectMutationOptions,
	projectQueryOptions,
} from '#lib/api/projects.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	exportProjectFormSchema,
	generatePassphrase,
} from '#lib/features/projects/lib/project-transfer.ts';
import { ServiceSelection } from '#lib/features/projects/state/service-selection.svelte.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import ServiceSelectionField from './service-selection-field.svelte';

let { projectId }: ExportProjectModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<ExportStep>(ExportStep.Services);

const projectQuery = createQuery(() => projectQueryOptions(projectId));
const selection = new ServiceSelection(
	() => projectQuery.data?.environments ?? []
);
const exportProject = createMutation(() => exportProjectMutationOptions());

const form = createAppForm(() => ({
	defaultValues: { passphrase: '', confirmation: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: exportProjectFormSchema },
	onSubmit: async ({ value: { passphrase } }) => {
		const exported = await submitMutation(async () => {
			const { content, fileName } = await exportProject.mutateAsync({
				project: { id: projectId },
				body: {
					serviceIds: selection.complete ? undefined : selection.serviceIds,
					passphrase,
				},
			});
			downloadFile(content, fileName);
		});
		if (exported) modal.settle();
	},
}));
const passphrase = form.useSelector((state) => state.values.passphrase);
const dirty = form.useSelector((state) => state.isDirty);
const submitting = form.useSelector((state) => state.isSubmitting);
const protecting = $derived(steps.current === ExportStep.Passphrase);
const title = $derived(protecting ? PASSPHRASE_TITLE : TITLE);
modal.guard({
	pending: () => submitting.current,
	dirty: () => dirty.current,
});

function generate(): void {
	const generated = generatePassphrase();
	form.setFieldValue('passphrase', generated);
	form.setFieldValue('confirmation', generated);
	announcer.announce(PASSPHRASE_GENERATED);
}
</script>

{#snippet passphraseActions()}
	<div class="-my-2 -mr-2 flex items-center">
		{#if passphrase.current}
			<CopyCodeButton code={passphrase.current} label="Copy passphrase" />
		{/if}
		<Chip variant="ghost" size="compact" onclick={generate}>Generate</Chip>
	</div>
{/snippet}

<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if protecting}
					<form.AppField name="passphrase">
						{#snippet children(field)}
							<field.TextField
								label="Passphrase"
								secret
								monospace
								autocomplete="new-password"
								labelExtra={passphraseActions}
								hint={PASSPHRASE_HINT}
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="confirmation">
						{#snippet children(field)}
							<field.TextField
								label="Confirm passphrase"
								secret
								monospace
								autocomplete="new-password"
							/>
						{/snippet}
					</form.AppField>
				{:else}
					<p class="text-pretty text-(--text-muted) text-sm">{DESCRIPTION}</p>
					<QueryView
						query={projectQuery}
						errorMessage="Couldn't load the project"
						loadingMessage="Loading the project"
					>
						<ServiceSelectionField label="Services to export" {selection} />
					</QueryView>
					<p class="text-pretty text-(--text-subtle) text-xs">
						{INCLUDED_DESCRIPTION}
					</p>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if protecting}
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
					<form.SubmitButton>Export project</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet primary()}
					<Chip
						variant="primary"
						disabled={projectQuery.data === undefined || !selection.ready}
						onclick={() => steps.go(ExportStep.Passphrase)}
					>
						Next
					</Chip>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
