<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { PASSKEY_NAME_MAX_LENGTH } from '@snapflow/schemas/auth/constants/identity.constants';

const RENAME_FAILED = 'Could not rename the passkey';

interface RenamePasskeyModalProps {
	id: string;
	name: string;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { renamePasskeyMutationOptions } from '#lib/api/account/passkeys.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { id, name }: RenamePasskeyModalProps = $props();

const modal = useModal();
const inputId = $props.id();
const renamePasskey = createMutation(() => renamePasskeyMutationOptions());
let draft = $derived(name);
const trimmed = $derived(draft.trim());
const unchanged = $derived(!trimmed || trimmed === name);

modal.guard({ dirty: () => !unchanged });

async function submit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	if (unchanged) return;
	let renamed = false;
	await modal.run(async () => {
		await renamePasskey.mutateAsync({ id, name: trimmed });
		renamed = true;
	}, RENAME_FAILED);
	if (renamed) modal.settle();
}
</script>

<ModalHeader>Rename passkey</ModalHeader>
<form class="contents" onsubmit={submit}>
	<ModalBody>
		<ModalField label="Name" for={inputId} required>
			<ChipInput
				id={inputId}
				bind:value={draft}
				maxlength={PASSKEY_NAME_MAX_LENGTH}
				autocomplete="off"
			/>
		</ModalField>
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip
				type="submit"
				variant="primary"
				loading={modal.pending}
				disabled={unchanged}
			>
				Save
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
