<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SshKey } from '@snapflow/api-client';
import { SshKeyOrigin } from '#lib/features/ssh-keys/lib/ssh-key-form.ts';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';
import KeySquare from '~icons/keyline-icons/key-square-two-tone';

interface SshKeyModalProps {
	sshKey: SshKey | null;
}

const SshKeyStep = {
	Origin: 'origin',
	Details: 'details',
	PublicKey: 'public-key',
} as const;

type SshKeyStep = (typeof SshKeyStep)[keyof typeof SshKeyStep];

const ORIGIN_CHOICES = [
	{
		origin: SshKeyOrigin.Generate,
		icon: KeyRound,
		title: 'Generate a key',
		meta: 'Snapflow creates the key pair',
	},
	{
		origin: SshKeyOrigin.Import,
		icon: KeySquare,
		title: 'Import a key',
		meta: 'Paste an existing private key',
	},
] as const;

const ORIGIN_TITLES = {
	[SshKeyOrigin.Generate]: 'Generate a key',
	[SshKeyOrigin.Import]: 'Import a key',
} as const satisfies Record<SshKeyOrigin, string>;

const STEP_TITLES = {
	[SshKeyStep.Origin]: 'Add SSH key',
	[SshKeyStep.PublicKey]: 'Add the public key to your git server',
} as const satisfies Record<Exclude<SshKeyStep, 'details'>, string>;

const EDIT_TITLE = 'Update SSH key';
const CREATE_DESCRIPTION =
	'Snapflow clones repositories over SSH with this key. The private key is stored encrypted and never shown again.';
const PUBLIC_KEY_DESCRIPTION =
	'Add it as a deploy key of the repository, or to an account that can read the repository.';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import { silentSuccessMutation } from '#lib/api/client/mutation-meta.ts';
import {
	createSshKeyMutationOptions,
	updateSshKeyMutationOptions,
} from '#lib/api/ssh-keys.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SubmitButton from '#lib/components/form/submit-button.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	createSshKeyBody,
	GENERATED_TYPE_OPTIONS,
	sshKeyFormSchema,
	sshKeyFormValues,
} from '#lib/features/ssh-keys/lib/ssh-key-form.ts';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';

let { sshKey }: SshKeyModalProps = $props();

const modal = useModal();
const create = createMutation(() =>
	silentSuccessMutation(createSshKeyMutationOptions())
);
const update = createMutation(() => updateSshKeyMutationOptions());
const clipboard = new CopyToClipboard();
const steps = new ModalSteps<SshKeyStep>(
	untrack(() => (sshKey ? SshKeyStep.Details : SshKeyStep.Origin))
);

let created = $state.raw<SshKey | null>(null);

const form = createAppForm(() => ({
	defaultValues: sshKeyFormValues(sshKey),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: sshKeyFormSchema },
	onSubmit: async ({ value }) => {
		if (sshKey) {
			const updated = await submitMutation(() =>
				update.mutateAsync({
					path: { sshKeyId: sshKey.id },
					body: {
						name: value.name.trim(),
						description: value.description.trim(),
					},
				})
			);
			if (updated) modal.settle();
			return;
		}
		await submitMutation(async () => {
			created = await create.mutateAsync({ body: createSshKeyBody(value) });
			steps.go(SshKeyStep.PublicKey);
		});
	},
}));
const origin = form.useSelector((state) => state.values.origin);
const isSubmitting = form.useSelector((state) => state.isSubmitting);
const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
const title = $derived.by(() => {
	if (steps.current !== SshKeyStep.Details) return STEP_TITLES[steps.current];
	return sshKey ? EDIT_TITLE : ORIGIN_TITLES[origin.current];
});

modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => steps.current === SshKeyStep.Details && !isDefaultValue.current,
});

function chooseOrigin(next: SshKeyOrigin): void {
	form.setFieldValue('origin', next, { dontUpdateMeta: true });
	steps.go(SshKeyStep.Details);
}
</script>

{#snippet backAction()}
	<Chip variant="secondary" disabled={isSubmitting.current} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader
	back={steps.canGoBack && steps.current === SshKeyStep.Details
		? steps.back
		: undefined}
>
	{title}
</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === SshKeyStep.Origin}
					<p class="text-pretty text-(--text-muted) text-sm">
						{CREATE_DESCRIPTION}
					</p>
					<div class="flex flex-col gap-2">
						{#each ORIGIN_CHOICES as choice (choice.origin)}
							<ModalChoice
								icon={choice.icon}
								title={choice.title}
								meta={choice.meta}
								onSelect={() => chooseOrigin(choice.origin)}
							/>
						{/each}
					</div>
				{:else if steps.current === SshKeyStep.PublicKey && created}
					<p class="text-pretty text-(--text-muted) text-sm">
						{PUBLIC_KEY_DESCRIPTION}
					</p>
					<code
						class="break-all surface-well p-3 font-mono text-(--text-primary) text-xs leading-5"
					>
						{created.publicKey}
					</code>
				{:else}
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label="Name"
								placeholder="Storefront deploy key"
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="description">
						{#snippet children(field)}
							<field.TextField
								label="Description (optional)"
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					{#if !sshKey && origin.current === SshKeyOrigin.Import}
						<form.AppField name="privateKey">
							{#snippet children(field)}
								<field.TextareaField
									label="Private key"
									monospace
									class="min-h-40"
									autocomplete="off"
									spellcheck={false}
									placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
									hint="OpenSSH or PEM format, without a passphrase."
								/>
							{/snippet}
						</form.AppField>
					{:else if !sshKey}
						<form.AppField name="type">
							{#snippet children(field)}
								<field.SelectField
									label="Type"
									options={GENERATED_TYPE_OPTIONS}
									hint="Choose RSA only for a git server that doesn't accept Ed25519."
								/>
							{/snippet}
						</form.AppField>
					{/if}
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === SshKeyStep.Origin}
			<ModalFooter />
		{:else if steps.current === SshKeyStep.PublicKey && created}
			{@const publicKey = created.publicKey}
			<ModalFooter cancelLabel="Close">
				{#snippet primary()}
					<Chip
						variant="primary"
						leftIcon={clipboard.copied ? Check : Copy}
						onclick={() => void clipboard.copy(publicKey)}
					>
						{clipboard.label('Copy public key')}
					</Chip>
				{/snippet}
			</ModalFooter>
		{:else if sshKey}
			<ModalFooter>
				{#snippet primary()}
					<SubmitButton>Update key</SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter secondary={backAction}>
				{#snippet primary()}
					<SubmitButton>Add key</SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
