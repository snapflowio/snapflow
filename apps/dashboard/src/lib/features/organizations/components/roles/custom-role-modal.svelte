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
	ORGANIZATION_ROLE_NAME_MAX_LENGTH,
	organizationRoleDescriptionSchema,
	organizationRoleNameSchema,
} from '@snapflow/organization-access';
import * as z from 'zod';
import type {
	CustomRoleInput,
	OrganizationCustomRole,
} from '#lib/api/organizations/roles.ts';

const customRoleSchema = z.object({
	name: z.string().trim().pipe(organizationRoleNameSchema),
	description: z.string().trim().pipe(organizationRoleDescriptionSchema),
	permissions: z.array(z.string()).min(1, 'Select at least one permission'),
});

interface CustomRoleModalProps {
	onSubmit: (input: CustomRoleInput) => Promise<unknown>;
	role: OrganizationCustomRole | null;
}
</script>

<script lang="ts">
import { CUSTOM_ROLE_STATEMENT } from '@snapflow/organization-access';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldError from '#lib/components/form/field-error.svelte';
import { firstFieldError } from '#lib/components/form/field-errors.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ApiKeyScopePicker from '#lib/features/organizations/components/api-keys/api-key-scope-picker.svelte';
import { toOrganizationPermission } from '#lib/features/organizations/lib/organization-permission.ts';
import {
	permissionKeys,
	permissionKeysToRecord,
	scopePermissionKeys,
	scopeResources,
} from '#lib/features/organizations/lib/organization-resources.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

const ROLE_SCOPE_RESOURCES = scopeResources(CUSTOM_ROLE_STATEMENT);
const ROLE_PERMISSION_KEYS = scopePermissionKeys(ROLE_SCOPE_RESOURCES);

let { onSubmit, role }: CustomRoleModalProps = $props();

const fieldId = $props.id();
const permissionsErrorId = `${fieldId}-permissions-error`;
const modal = useModal();
const permission = getOrganizationPermission();

function isGrantable(resource: string, action: string): boolean {
	const requested = toOrganizationPermission(resource, action);
	return requested !== null && permission.can(requested);
}

const form = createAppForm(() => ({
	defaultValues: {
		name: role?.role ?? '',
		description: role?.description ?? '',
		permissions: role
			? permissionKeys(role.permission).filter((key) =>
					ROLE_PERMISSION_KEYS.has(key)
				)
			: [],
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: customRoleSchema },
	onSubmit: async ({ value }) => {
		const saved = await submitMutation(() =>
			onSubmit({
				name: value.name.trim(),
				description: value.description.trim(),
				permission: permissionKeysToRecord(value.permissions),
			})
		);
		if (saved) modal.settle();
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

<ModalHeader>{role ? 'Edit role' : 'Create role'}</ModalHeader>
<form novalidate class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="name">
				{#snippet children(field)}
					<field.TextField
						id={`${fieldId}-name`}
						label="Name"
						placeholder="deployer"
						maxlength={ORGANIZATION_ROLE_NAME_MAX_LENGTH}
						autocomplete="off"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="description">
				{#snippet children(field)}
					<field.TextareaField
						id={`${fieldId}-description`}
						label="Description (optional)"
						placeholder="Deploys sandboxes from approved snapshots"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="permissions">
				{#snippet children(field)}
					<div class="flex flex-col gap-2">
						<ApiKeyScopePicker
							resources={ROLE_SCOPE_RESOURCES}
							value={field.state.value}
							onChange={field.handleChange}
							{isGrantable}
							describedBy={firstFieldError(field.state.meta.errors)
								? permissionsErrorId
								: undefined}
						/>
						{#if firstFieldError(field.state.meta.errors)}
							<FieldError
								id={permissionsErrorId}
								errors={field.state.meta.errors}
							/>
						{/if}
					</div>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton
					>{role ? 'Save role' : 'Create role'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
