<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { LicenseSanctionsCase } from '@snapflow/api-client';

const LICENCE_REQUIRED = 'The licence number is required';
const NOTE_REQUIRED = 'A note is required';
const DESCRIPTION =
	'OFAC issued a specific licence for this party. Service resumes under the licence and blocked property can be released.';

interface SanctionsLicenceModalProps {
	onSubmit: (
		licence: Omit<LicenseSanctionsCase, 'reviewedStatus'>
	) => Promise<unknown>;
}
</script>

<script lang="ts">
import {
	SANCTIONS_DECISION_NOTE_MAX_LENGTH,
	SANCTIONS_LICENCE_NUMBER_MAX_LENGTH,
} from '@snapflow/schemas/billing/constants/compliance-text.constants';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { onSubmit }: SanctionsLicenceModalProps = $props();

const modal = useModal();
const fieldId = $props.id();
const licenceId = `${fieldId}-licence`;
const licenceErrorId = `${licenceId}-error`;
const noteId = `${fieldId}-note`;
const noteErrorId = `${noteId}-error`;
let licenceNumber = $state('');
let note = $state('');
let validating = $state(false);
const licenceError = $derived(
	validating && !licenceNumber.trim() ? LICENCE_REQUIRED : null
);
const noteError = $derived(validating && !note.trim() ? NOTE_REQUIRED : null);

modal.guard({
	dirty: () => licenceNumber.trim().length > 0 || note.trim().length > 0,
});

async function submit(): Promise<void> {
	validating = true;
	if (licenceError || noteError) return;
	const submitted = await modal.run(async () => {
		await onSubmit({
			licenceNumber: licenceNumber.trim(),
			note: note.trim(),
		});
		return true;
	}, null);
	if (submitted) modal.settle();
}
</script>

<ModalHeader>Record licence</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	<ModalField
		label="Licence number"
		for={licenceId}
		required
		error={licenceError}
		errorId={licenceErrorId}
	>
		<ChipInput
			id={licenceId}
			aria-required="true"
			aria-describedby={licenceError ? licenceErrorId : undefined}
			maxlength={SANCTIONS_LICENCE_NUMBER_MAX_LENGTH}
			error={licenceError !== null}
			disabled={modal.pending}
			bind:value={licenceNumber}
		/>
	</ModalField>
	<ModalField
		label="Note"
		for={noteId}
		required
		error={noteError}
		errorId={noteErrorId}
	>
		<ChipInput
			id={noteId}
			aria-required="true"
			aria-describedby={noteError ? noteErrorId : undefined}
			placeholder="Recorded with the case"
			maxlength={SANCTIONS_DECISION_NOTE_MAX_LENGTH}
			error={noteError !== null}
			disabled={modal.pending}
			bind:value={note}
		/>
	</ModalField>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			onclick={() => void submit()}
		>
			Record licence
		</Chip>
	{/snippet}
</ModalFooter>
