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
	registryNameField,
	registryUsernameField,
} from '@snapflow/schemas/registry/schemas/registry-fields.schema';
import * as z from 'zod';
import { platformRegistryUrlSchema } from '#lib/features/registries/lib/registry-validation.ts';

const schema = z.object({
	registryName: registryNameField,
	registryUrl: platformRegistryUrlSchema,
	username: registryUsernameField,
	password: z.string().min(1, 'Password is required'),
	imagePrefix: z.string().trim(),
});

const DEFAULT_VALUES: z.input<typeof schema> = {
	registryName: '',
	registryUrl: '',
	username: '',
	password: '',
	imagePrefix: '',
};
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { createPlatformRegistryMutationOptions } from '#lib/api/admin/platform-settings.ts';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

const modal = useModal();
const registryCreation = new IdempotentSubmission();
const create = createMutation(() =>
	createPlatformRegistryMutationOptions(registryCreation)
);
const form = createAppForm(() => ({
	defaultValues: DEFAULT_VALUES,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: schema },
	onSubmit: async ({ value }) => {
		const parsed = schema.parse(value);
		const created = await submitMutation(() =>
			create.mutateAsync({
				...parsed,
				imagePrefix: parsed.imagePrefix || null,
			})
		);
		if (created) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
}));

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader>New platform registry</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="registryName">
				{#snippet children(field)}
					<field.TextField label="Name" placeholder="platform" />
				{/snippet}
			</form.AppField>
			<form.AppField name="registryUrl">
				{#snippet children(field)}
					<field.TextField
						label="URL"
						placeholder="https://registry.example.com"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="username">
				{#snippet children(field)}
					<field.TextField label="Username" />
				{/snippet}
			</form.AppField>
			<form.AppField name="password">
				{#snippet children(field)}
					<field.TextField label="Password" secret />
				{/snippet}
			</form.AppField>
			<form.AppField name="imagePrefix">
				{#snippet children(field)}
					<field.TextField label="Image prefix (optional)" />
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Create registry</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
