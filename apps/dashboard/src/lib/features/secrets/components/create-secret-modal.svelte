<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DESCRIPTION_ROWS = 4;
const NAME_REQUIRED = 'Name is required';
const VALUE_REQUIRED = 'Value is required';
const VALUE_HINT = "You can't view it after saving.";
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { createSecretMutationOptions } from '#lib/api/secrets.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import SecretValueField from './secret-value-field.svelte';

const modal = useModal();
const id = $props.id();
const secretCreation = new IdempotentSubmission();
const createSecret = createMutation(() =>
	createSecretMutationOptions(secretCreation)
);

let name = $state('');
let description = $state('');
let value = $state('');
let attempted = $state(false);

const nameError = $derived(
	attempted && name.trim().length === 0 ? NAME_REQUIRED : null
);
const valueError = $derived(
	attempted && value.length === 0 ? VALUE_REQUIRED : null
);

modal.guard({
	pending: () => createSecret.isPending,
	dirty: () => name !== '' || description !== '' || value !== '',
});

function create(event: SubmitEvent): void {
	event.preventDefault();
	attempted = true;
	if (nameError || valueError) {
		document.getElementById(`${id}-${nameError ? 'name' : 'value'}`)?.focus();
		return;
	}
	if (createSecret.isPending) return;
	createSecret.mutate(
		{ name, description, value },
		{ onSuccess: () => modal.settle() }
	);
}
</script>

<ModalHeader>New secret</ModalHeader>
<form class="contents" onsubmit={create}>
	<ModalBody>
		<ModalField
			label="Name"
			for={`${id}-name`}
			required
			error={nameError}
			errorId={`${id}-name-error`}
		>
			<ChipInput
				id={`${id}-name`}
				bind:value={name}
				placeholder="DATABASE_URL"
				autocomplete="off"
				error={Boolean(nameError)}
				aria-invalid={nameError ? true : undefined}
				aria-describedby={nameError ? `${id}-name-error` : undefined}
			/>
		</ModalField>
		<ModalField
			label="Value"
			for={`${id}-value`}
			required
			hint={VALUE_HINT}
			hintId={`${id}-value-hint`}
			error={valueError}
			errorId={`${id}-value-error`}
		>
			<SecretValueField
				id={`${id}-value`}
				bind:value
				placeholder="Enter value"
				error={Boolean(valueError)}
				aria-invalid={valueError ? true : undefined}
				aria-describedby={valueError ? `${id}-value-error` : `${id}-value-hint`}
			/>
		</ModalField>
		<ModalField label="Description (optional)" for={`${id}-description`}>
			<ChipTextarea
				id={`${id}-description`}
				bind:value={description}
				rows={DESCRIPTION_ROWS}
				placeholder="Add a description..."
				autocomplete="off"
			/>
		</ModalField>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip type="submit" variant="primary" loading={createSecret.isPending}>
				Create secret
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
