<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const HASH_REQUIRED = 'The transaction hash is required';
const HASH_INVALID =
	'Enter the 66-character transaction hash, starting with 0x';
const DESCRIPTION =
	'Enter the transaction in which the Safe executed this batch. Snapflow checks the transfers in its receipt before it records the batch.';

interface RecordBatchModalProps {
	onSubmit: (transactionHash: string) => Promise<unknown>;
}
</script>

<script lang="ts">
import { isHash } from 'viem';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { TRANSACTION_HASH_LENGTH } from '#lib/features/admin/lib/lists/sanctions-cases-list.ts';

let { onSubmit }: RecordBatchModalProps = $props();

const modal = useModal();
const hashId = $props.id();
const hashErrorId = `${hashId}-error`;
let transactionHash = $state('');
let validating = $state(false);
const hashError = $derived.by(() => {
	if (!validating) return null;
	const hash = transactionHash.trim();
	if (!hash) return HASH_REQUIRED;
	return isHash(hash) ? null : HASH_INVALID;
});

modal.guard({ dirty: () => transactionHash.trim().length > 0 });

async function submit(): Promise<void> {
	validating = true;
	if (hashError) return;
	const submitted = await modal.run(async () => {
		await onSubmit(transactionHash.trim());
		return true;
	}, null);
	if (submitted) modal.settle();
}
</script>

<ModalHeader>Record executed batch</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	<ModalField
		label="Transaction hash"
		for={hashId}
		required
		error={hashError}
		errorId={hashErrorId}
	>
		<ChipInput
			id={hashId}
			aria-required="true"
			aria-describedby={hashError ? hashErrorId : undefined}
			class="w-full font-mono"
			placeholder="0x"
			autocomplete="off"
			spellcheck={false}
			maxlength={TRANSACTION_HASH_LENGTH}
			error={hashError !== null}
			disabled={modal.pending}
			bind:value={transactionHash}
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
			Record batch
		</Chip>
	{/snippet}
</ModalFooter>
