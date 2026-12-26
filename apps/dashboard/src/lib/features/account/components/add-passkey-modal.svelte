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
	PASSKEY_NAME_MAX_LENGTH,
	passkeyNameSchema,
} from '@snapflow/schemas/auth/constants/identity.constants';
import * as z from 'zod';

const passkeySchema = z.object({ name: passkeyNameSchema });

interface AddPasskeyModalProps {
	createsWallet: boolean;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { addPasskeyMutationOptions } from '#lib/api/account/passkeys.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { createsWallet }: AddPasskeyModalProps = $props();

const modal = useModal();
const addPasskey = createMutation(() => addPasskeyMutationOptions());
const form = createAppForm(() => ({
	defaultValues: { name: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: passkeySchema },
	onSubmit: async ({ value }) => {
		const added = await submitMutation(() =>
			addPasskey.mutateAsync(value.name.trim() || undefined)
		);
		if (added) modal.settle();
	},
}));
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({ pending: () => submitting.current });
</script>

<ModalHeader>Add passkey</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-(--text-muted) text-sm">
				Use this device, a password manager or a security key.
			</p>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						id="passkey-name"
						label="Name (optional)"
						placeholder="MacBook Touch ID"
						autocomplete="off"
						maxlength={PASSKEY_NAME_MAX_LENGTH}
					/>
				{/snippet}
			</form.AppField>
			{#if createsWallet}
				<p class="text-(--text-subtle) text-xs">
					This passkey also creates the team wallet.
				</p>
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Continue</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
