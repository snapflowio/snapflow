<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceBasicAuth } from '@snapflow/api-client';

interface ServiceBasicAuthModalProps {
	serviceId: string;
	credential: ServiceBasicAuth | null;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createServiceBasicAuthMutationOptions,
	updateServiceBasicAuthMutationOptions,
} from '#lib/api/services/networking.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { basicAuthFormSchema } from '#lib/features/services/lib/forms/advanced-forms.ts';

let { serviceId, credential }: ServiceBasicAuthModalProps = $props();

const modal = useModal();

const create = createMutation(() =>
	createServiceBasicAuthMutationOptions(serviceId)
);
const update = createMutation(() => updateServiceBasicAuthMutationOptions());

const form = createAppForm(() => ({
	defaultValues: { username: credential?.username ?? '', password: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: basicAuthFormSchema(credential !== null) },
	onSubmit: async ({ value }) => {
		const username = value.username.trim();
		const { password } = value;
		const saved = await submitMutation(() =>
			credential
				? update.mutateAsync({
						credential,
						body: { username, password: password || undefined },
					})
				: create.mutateAsync({ username, password })
		);
		if (saved) modal.settle();
	},
}));
const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
const isSubmitting = form.useSelector((state) => state.isSubmitting);
modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !isDefaultValue.current,
});
</script>

<ModalHeader>{credential ? 'Update user' : 'Add user'}</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">
				Browsers ask for this username and password before they open the
				service.
			</p>
			<form.AppField name="username">
				{#snippet children(field)}
					<field.TextField
						label="Username"
						placeholder="admin"
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="password">
				{#snippet children(field)}
					<field.TextField
						label="Password"
						secret
						autocomplete="new-password"
						hint={credential ? 'Leave blank to keep the password' : undefined}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton
					>{credential ? 'Update user' : 'Add user'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
