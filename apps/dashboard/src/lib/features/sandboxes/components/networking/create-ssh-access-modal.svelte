<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { SSH_ACCESS_LIFETIME_LIMITS } from '@snapflow/schemas/sandbox/constants/ssh-access.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

const { minimumLifetimeMinutes, maximumLifetimeMinutes } =
	SSH_ACCESS_LIFETIME_LIMITS;
const DEFAULT_SSH_ACCESS_EXPIRY_MINUTES = '60';

const sshAccessSchema = z.object({
	expiryMinutes: wholeNumberText({
		minimum: minimumLifetimeMinutes,
		maximum: maximumLifetimeMinutes,
		message: `Expiry must be between ${minimumLifetimeMinutes} and ${maximumLifetimeMinutes} minutes`,
	}),
});

interface CreateSshAccessModalProps {
	sandboxId: string;
}
</script>

<script lang="ts">
import type { SshAccess } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { silentSuccessMutation } from '#lib/api/client/mutation-meta.ts';
import { createSshAccessMutationOptions } from '#lib/api/sandboxes/ssh-access.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { formatDateTime } from '#lib/utils/format.ts';

const CREATE_VIEW = 'create';
const REVEAL_VIEW = 'reveal';

let { sandboxId }: CreateSshAccessModalProps = $props();

const fieldId = $props.id();
const commandHintId = `${fieldId}-command-hint`;
const hostKeyHintId = `${fieldId}-host-key-hint`;
const modal = useModal();
const create = createMutation(() =>
	silentSuccessMutation(createSshAccessMutationOptions(sandboxId))
);
const sshAccessCreation = new IdempotentSubmission();
let sshAccess = $state.raw<SshAccess | null>(null);
let acknowledged = $state(false);

const form = createAppForm(() => ({
	defaultValues: { expiryMinutes: DEFAULT_SSH_ACCESS_EXPIRY_MINUTES },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: sshAccessSchema },
	onSubmit: async ({ value }) => {
		const request = {
			path: { sandboxIdOrName: sandboxId },
			query: { expiresInMinutes: Number(value.expiryMinutes) },
		};
		await submitMutation(async () => {
			sshAccess = await sshAccessCreation.send(request, (headers) =>
				create.mutateAsync({ ...request, headers })
			);
		});
	},
}));
const isSubmitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => isSubmitting.current,
	dismissible: () => sshAccess === null || acknowledged,
});
</script>

<ModalHeader>
	{sshAccess ? 'Copy your SSH command' : 'Create SSH access'}
</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={sshAccess ? REVEAL_VIEW : CREATE_VIEW}>
				{#if sshAccess}
					<ModalField
						label="SSH command"
						hintId={commandHintId}
						hint={`Shown once. Expires ${formatDateTime(sshAccess.expiresAt)}.`}
					>
						<ChipCopyInput
							value={sshAccess.sshCommand}
							copyLabel="Copy SSH command"
							aria-label="SSH command"
							aria-describedby={commandHintId}
						/>
					</ModalField>
					<ModalField
						label="Host key"
						hintId={hostKeyHintId}
						hint="Pin this Edge relay host key before connecting."
					>
						<ChipCopyInput
							value={sshAccess.hostPublicKey}
							copyLabel="Copy SSH host key"
							aria-label="Host key"
							aria-describedby={hostKeyHintId}
						/>
					</ModalField>
					<LabeledCheckbox
						checked={acknowledged}
						onCheckedChange={(checked) => (acknowledged = checked)}
					>
						I copied the SSH command
					</LabeledCheckbox>
				{:else}
					<form.AppField name="expiryMinutes">
						{#snippet children(field)}
							<field.TextField
								label="Expires after (minutes)"
								type="number"
								min={minimumLifetimeMinutes}
								max={maximumLifetimeMinutes}
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if sshAccess}
			<ModalFooter cancel={false}>
				{#snippet primary()}
					<Chip
						variant="primary"
						disabled={!acknowledged}
						onclick={() => modal.settle()}
					>
						Done
					</Chip>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>Create access</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
