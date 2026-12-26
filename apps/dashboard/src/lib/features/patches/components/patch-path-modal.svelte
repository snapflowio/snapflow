<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface PatchPathModalProps {
	isDirectory: (path: string) => boolean;
	onSubmit: (path: string) => void;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { patchFileFormSchema } from '#lib/features/patches/lib/patch-path.ts';

let { isDirectory, onSubmit }: PatchPathModalProps = $props();

const modal = useModal();

const schema = $derived(patchFileFormSchema(isDirectory));
const form = createAppForm(() => ({
	defaultValues: { filePath: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: schema },
	onSubmit: ({ value }) => {
		const { filePath } = schema.parse(value);
		modal.settle();
		onSubmit(filePath);
	},
}));
const isDefaultValue = form.useSelector((state) => state.isDefaultValue);
modal.guard({ dirty: () => !isDefaultValue.current });
</script>

<ModalHeader>New file</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<form.AppField name="filePath">
				{#snippet children(field)}
					<field.TextField
						label="File path"
						monospace
						autocomplete="off"
						placeholder="config/production.json"
						hint="Relative to the root of your source. A file that already exists there is replaced."
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Continue</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
