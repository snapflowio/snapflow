<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Destination } from '@snapflow/api-client';

interface DestinationModalProps {
	destination: Destination | null;
}

const DestinationStep = {
	Bucket: 'bucket',
	Credentials: 'credentials',
} as const;

type DestinationStep = (typeof DestinationStep)[keyof typeof DestinationStep];

const BUCKET_FIELDS: ReadonlySet<string> = new Set([
	'name',
	'endpoint',
	'bucket',
	'region',
]);

const KEEP_HINT = 'Leave empty to keep the saved one.';
</script>

<script lang="ts">
import { DEFAULT_DESTINATION_REGION } from '@snapflow/schemas/destination/constants/destination.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createDestinationMutationOptions,
	testDestinationMutationOptions,
	updateDestinationMutationOptions,
} from '#lib/api/destinations.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import { FormStep } from '#lib/components/form/form-step.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	canTestDestination,
	destinationBody,
	destinationConnection,
	destinationFormSchema,
	destinationFormValues,
	updateDestinationBody,
} from '#lib/features/destinations/lib/destination-form.ts';
import EncryptionKeyModal from './encryption-key-modal.svelte';

let { destination }: DestinationModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<DestinationStep>(DestinationStep.Bucket);
const create = createMutation(() => createDestinationMutationOptions());
const update = createMutation(() => updateDestinationMutationOptions());
const test = createMutation(() => testDestinationMutationOptions());
const secretHint = $derived(destination ? KEEP_HINT : undefined);
const title = $derived(destination ? 'Update destination' : 'Add destination');
let revealing = $state.raw<Destination | null>(null);

const formStep = new FormStep(
	() => steps.current,
	(active, field) =>
		active === DestinationStep.Credentials || BUCKET_FIELDS.has(field)
);
const form = createAppForm(() => ({
	defaultValues: destinationFormValues(destination),
	validationLogic: revalidateLogic(),
	validators: {
		onDynamic: formStep.validator(destinationFormSchema(destination !== null)),
	},
	onSubmit: async ({ value }) => {
		if (steps.current === DestinationStep.Bucket) {
			steps.go(DestinationStep.Credentials);
			return;
		}
		const saving = destination
			? update.mutateAsync({
					path: { destinationId: destination.id },
					body: updateDestinationBody(value),
				})
			: create.mutateAsync({ body: destinationBody(value) });
		const saved = await saving.catch(() => null);
		if (saved) finish(saved);
	},
}));
const values = form.useSelector((state) => state.values);
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const asksForKey = $derived(
	values.current.encryptionEnabled && !destination?.encryptionRecipient
);

modal.guard({
	pending: () => submitting.current,
	dirty: () => revealing === null && !pristine.current,
});

function finish(saved: Destination): void {
	if (
		saved.encryptionRecipient &&
		saved.encryptionRecipient !== destination?.encryptionRecipient
	) {
		revealing = saved;
		return;
	}
	modal.settle();
}
</script>

{#if revealing}
	<EncryptionKeyModal destination={revealing} takesFocus />
{:else}
	<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
		{title}
	</ModalHeader>
	<form class="contents" onsubmit={formStep.submitHandler(form)}>
		<form.AppForm>
			<ModalBody>
				<ModalViewport key={steps.current} direction={steps.direction}>
					{#if steps.current === DestinationStep.Bucket}
						<p class="text-pretty text-(--text-muted) text-sm">
							Any bucket with an S3 API works, such as AWS S3, Cloudflare R2,
							Backblaze B2 or MinIO.
						</p>
						<form.AppField name="name">
							{#snippet children(field)}
								<field.TextField label="Name" placeholder="Nightly backups" />
							{/snippet}
						</form.AppField>
						<form.AppField name="endpoint">
							{#snippet children(field)}
								<field.TextField
									label="Endpoint"
									monospace
									placeholder="https://s3.eu-central-1.amazonaws.com"
									hint="The S3 API address, without the bucket name."
								/>
							{/snippet}
						</form.AppField>
						<FieldGrid>
							<form.AppField name="bucket">
								{#snippet children(field)}
									<field.TextField
										label="Bucket"
										monospace
										placeholder="acme-backups"
									/>
								{/snippet}
							</form.AppField>
							<form.AppField name="region">
								{#snippet children(field)}
									<field.TextField
										label="Region (optional)"
										monospace
										placeholder={DEFAULT_DESTINATION_REGION}
									/>
								{/snippet}
							</form.AppField>
						</FieldGrid>
					{:else}
						<form.AppField name="accessKeyId">
							{#snippet children(field)}
								<field.TextField
									label="Access key"
									monospace
									autocomplete="off"
									hint={secretHint}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="secretAccessKey">
							{#snippet children(field)}
								<field.TextField
									label="Secret access key"
									secret
									monospace
									autocomplete="new-password"
									hint={secretHint}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="encryptionEnabled">
							{#snippet children(field)}
								<field.SwitchField
									label="Encrypt new backups"
									description="Files are encrypted on the machine before they are uploaded. Files you already have stay as they are."
								/>
							{/snippet}
						</form.AppField>
						{#if asksForKey}
							<form.AppField name="encryptionKey">
								{#snippet children(field)}
									<field.TextField
										label="Encryption key"
										secret
										monospace
										autocomplete="off"
										hint="Leave it empty to generate one. Enter your own to read backups from an earlier destination."
									/>
								{/snippet}
							</form.AppField>
						{/if}
					{/if}
				</ModalViewport>
			</ModalBody>
			{#if steps.current === DestinationStep.Bucket}
				<ModalFooter>
					{#snippet primary()}
						<form.SubmitButton>Next</form.SubmitButton>
					{/snippet}
				</ModalFooter>
			{:else}
				<ModalFooter>
					{#snippet leading()}
						<Chip
							variant="secondary"
							size="compact"
							disabled={!canTestDestination(values.current)}
							loading={test.isPending}
							onclick={() =>
								test.mutate({ body: destinationConnection(values.current) })}
						>
							Test connection
						</Chip>
					{/snippet}
					{#snippet secondary()}
						<Chip
							variant="secondary"
							disabled={submitting.current}
							onclick={steps.back}
							>Back</Chip
						>
					{/snippet}
					{#snippet primary()}
						<form.SubmitButton
							>{destination
								? 'Update destination'
								: 'Add destination'}</form.SubmitButton
						>
					{/snippet}
				</ModalFooter>
			{/if}
		</form.AppForm>
	</form>
{/if}
