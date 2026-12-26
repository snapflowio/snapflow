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
const NAME_HINT = 'A secret that services use cannot be renamed.';
</script>

<script lang="ts">
import type { Secret } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { updateSecretMutationOptions } from '#lib/api/secrets.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

interface EditSecretModalProps {
	secret: Secret;
}

let { secret }: EditSecretModalProps = $props();

const modal = useModal();
const id = $props.id();
const update = createMutation(() => updateSecretMutationOptions(secret));
let nameDraft = $state<string | null>(null);
let descriptionDraft = $state<string | null>(null);

const savedDescription = $derived(secret.description ?? '');
const name = $derived(nameDraft ?? secret.name);
const description = $derived(descriptionDraft ?? savedDescription);
const dirty = $derived(
	name.trim() !== secret.name || description.trim() !== savedDescription
);
const nameError = $derived(
	nameDraft !== null && !name.trim() ? NAME_REQUIRED : null
);

modal.guard({ pending: () => update.isPending, dirty: () => dirty });

function save(event: SubmitEvent): void {
	event.preventDefault();
	if (!dirty || nameError || update.isPending) return;
	update.mutate(
		{ name: name.trim(), description: description.trim() },
		{ onSuccess: () => modal.settle() }
	);
}
</script>

<ModalHeader>Edit secret</ModalHeader>
<form class="contents" onsubmit={save}>
	<ModalBody>
		<ModalField
			label="Name"
			for={`${id}-name`}
			required
			hint={NAME_HINT}
			hintId={`${id}-name-hint`}
			error={nameError}
			errorId={`${id}-name-error`}
		>
			<ChipInput
				id={`${id}-name`}
				value={name}
				oninput={(event) => (nameDraft = event.currentTarget.value)}
				error={Boolean(nameError)}
				aria-invalid={nameError ? true : undefined}
				aria-describedby={nameError ? `${id}-name-error` : `${id}-name-hint`}
				autocomplete="off"
			/>
		</ModalField>
		<ModalField label="Description (optional)" for={`${id}-description`}>
			<ChipTextarea
				id={`${id}-description`}
				value={description}
				oninput={(event) => (descriptionDraft = event.currentTarget.value)}
				rows={DESCRIPTION_ROWS}
				placeholder="Add a description..."
				autocomplete="off"
			/>
		</ModalField>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip
				type="submit"
				variant="primary"
				loading={update.isPending}
				disabled={!dirty || Boolean(nameError)}
			>
				Save
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
