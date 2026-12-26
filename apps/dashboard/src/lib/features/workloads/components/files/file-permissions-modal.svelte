<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';
import type { FilePermissions } from '#lib/api/workloads/files-mutations.ts';
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';

interface FilePermissionsModalProps {
	node: FilesystemNode;
	onSave: (permissions: FilePermissions) => Promise<unknown>;
}

const REQUIRED_MESSAGE = 'Enter a name or a numeric ID';

const filePermissionsFormSchema = z.object({
	mode: z
		.string()
		.trim()
		.regex(/^[0-7]{3,4}$/, 'Enter 3 or 4 digits from 0 to 7, such as 644'),
	owner: z.string().trim().min(1, REQUIRED_MESSAGE),
	group: z.string().trim().min(1, REQUIRED_MESSAGE),
});
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { node, onSave }: FilePermissionsModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: {
		mode: node.permissions,
		owner: node.owner,
		group: node.group,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: filePermissionsFormSchema },
	onSubmit: async ({ value }) => {
		const { mode, owner, group } = filePermissionsFormSchema.parse(value);
		const saved = await submitMutation(() =>
			onSave({
				mode,
				owner: owner === node.owner ? undefined : owner,
				group: group === node.group ? undefined : group,
			})
		);
		if (saved) modal.settle();
	},
}));
const isSubmitting = form.useSelector((state) => state.isSubmitting);
const pristine = form.useSelector((state) => state.isDefaultValue);

modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>Permissions</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty break-all text-(--text-muted) text-sm">
				{node.path}
			</p>
			<form.AppField name="mode">
				{#snippet children(field)}
					<field.TextField
						label="Mode"
						inputmode="numeric"
						placeholder="644"
						hint="Octal mode for owner, group and everyone else."
					/>
				{/snippet}
			</form.AppField>
			<FieldGrid>
				<form.AppField name="owner">
					{#snippet children(field)}
						<field.TextField label="Owner" />
					{/snippet}
				</form.AppField>
				<form.AppField name="group">
					{#snippet children(field)}
						<field.TextField label="Group" />
					{/snippet}
				</form.AppField>
			</FieldGrid>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Save</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
