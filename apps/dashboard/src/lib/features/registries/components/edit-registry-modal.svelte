<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminUpdateRegistry, UpdateRegistry } from '@snapflow/api-client';
import type { EditableRegistry } from '#lib/features/registries/lib/registry-form.ts';

type RegistryChanges = UpdateRegistry & AdminUpdateRegistry;

interface EditRegistryModalProps {
	registry: EditableRegistry;
	onEditRegistry: (changes: RegistryChanges) => Promise<unknown>;
	platform?: boolean;
}
</script>

<script lang="ts">
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	savedRegistrySchema,
	savedRegistryValues,
} from '#lib/features/registries/lib/registry-form.ts';
import {
	DEFAULT_REGISTRY_PROVIDER,
	registryProviderOf,
} from '#lib/features/registries/lib/registry-provider-specs.ts';
import { createRegistryForm } from '#lib/features/registries/state/registry-form.svelte.ts';
import RegistryFields from './registry-fields.svelte';

let {
	registry,
	onEditRegistry,
	platform = false,
}: EditRegistryModalProps = $props();

const modal = useModal();
const provider = $derived(
	platform ? DEFAULT_REGISTRY_PROVIDER : registryProviderOf(registry)
);
const form = createRegistryForm(() => ({
	defaultValues: savedRegistryValues(registry),
	schema: savedRegistrySchema(registry, provider, platform),
	save: async ({ password, imagePrefix, ...values }) => {
		const saved = await submitMutation(() =>
			onEditRegistry({
				...values,
				password: password || undefined,
				imagePrefix: imagePrefix || null,
			})
		);
		if (saved) modal.settle();
	},
}));
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>Edit registry</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<RegistryFields {form} {provider} saved />
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Save</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
