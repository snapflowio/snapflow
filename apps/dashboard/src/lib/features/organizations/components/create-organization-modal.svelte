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
	ORGANIZATION_NAME_MAX_LENGTH,
	ORGANIZATION_SLUG_MAX_LENGTH,
	organizationNameSchema,
} from '@snapflow/schemas/auth/constants/identity.constants';
import * as z from 'zod';
import {
	organizationSlugSchema,
	slugifyOrganizationName,
} from '#lib/features/organizations/lib/organization-slug.ts';

const createOrganizationSchema = z.object({
	name: organizationNameSchema,
	slug: organizationSlugSchema,
});

type CreateOrganizationValues = z.infer<typeof createOrganizationSchema>;

const EMPTY_ORGANIZATION: CreateOrganizationValues = { name: '', slug: '' };
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { createOrganizationMutationOptions } from '#lib/api/auth/organization.ts';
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
const create = createMutation(() => createOrganizationMutationOptions());
const form = createAppForm(() => ({
	defaultValues: EMPTY_ORGANIZATION,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: createOrganizationSchema },
	onSubmit: async ({ value }) => {
		const created = await submitMutation(() => create.mutateAsync(value));
		if (created) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: state.isDirty,
	submitting: state.isSubmitting,
}));

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader>Create organization</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField
				name="name"
				listeners={{
					onChange: ({ value }) => {
						if (!form.getFieldMeta('slug')?.isDirty) {
							form.setFieldValue('slug', slugifyOrganizationName(value), {
								dontUpdateMeta: true,
							});
						}
					},
				}}
			>
				{#snippet children(field)}
					<field.TextField
						id="organization-name"
						label="Name"
						placeholder="Acme Robotics"
						maxlength={ORGANIZATION_NAME_MAX_LENGTH}
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="slug">
				{#snippet children(field)}
					<field.TextField
						id="organization-slug"
						label="Slug"
						placeholder="acme-robotics"
						maxlength={ORGANIZATION_SLUG_MAX_LENGTH}
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<p class="text-(--text-muted) text-xs">
				The new organization becomes active after it is created.
			</p>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Create organization</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
