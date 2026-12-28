<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Secret } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { rotateSecretMutationOptions } from '#lib/api/secrets.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import SecretValueField from './secret-value-field.svelte';

interface SecretVersionModalProps {
	secret: Secret;
}

let { secret }: SecretVersionModalProps = $props();

const modal = useModal();
const id = $props.id();
const secretRotation = new IdempotentSubmission();
const rotate = createMutation(() =>
	rotateSecretMutationOptions(secretRotation)
);
let value = $state('');

modal.guard({
	pending: () => rotate.isPending,
	dirty: () => value.length > 0,
});

function save(event: SubmitEvent): void {
	event.preventDefault();
	if (value.length === 0 || rotate.isPending) return;
	rotate.mutate({ secret, value }, { onSuccess: () => modal.settle() });
}
</script>

<ModalHeader>New version</ModalHeader>
<form class="contents" onsubmit={save}>
	<ModalBody>
		<ModalField
			label="Value"
			for={`${id}-value`}
			required
			hint="Services use it from their next deployment, sandboxes once you save their secret variables."
			hintId={`${id}-value-hint`}
		>
			<SecretValueField
				id={`${id}-value`}
				bind:value
				placeholder="Enter the new value"
				aria-describedby={`${id}-value-hint`}
			/>
		</ModalField>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip
				type="submit"
				variant="primary"
				loading={rotate.isPending}
				disabled={value.length === 0}
			>
				Create version
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
