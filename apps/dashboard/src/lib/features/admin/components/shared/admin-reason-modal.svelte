<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DEFAULT_LABEL = 'Reason';
const DEFAULT_PLACEHOLDER = 'Recorded in the audit log';
const REQUIRED_SUFFIX = ' is required';

interface AdminReasonModalProps {
	title: string;
	description: string;
	label?: string;
	placeholder?: string;
	confirmLabel: string;
	destructive?: boolean;
	maxLength: number;
	onSubmit: (reason: string) => Promise<unknown>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let {
	title,
	description,
	label = DEFAULT_LABEL,
	placeholder = DEFAULT_PLACEHOLDER,
	confirmLabel,
	destructive = false,
	maxLength,
	onSubmit,
}: AdminReasonModalProps = $props();

const modal = useModal();
const reasonId = $props.id();
const reasonErrorId = `${reasonId}-error`;
let reason = $state('');
let validating = $state(false);
const reasonError = $derived(
	validating && !reason.trim() ? `${label}${REQUIRED_SUFFIX}` : null
);

modal.guard({ dirty: () => reason.trim().length > 0 });

async function submit(): Promise<void> {
	validating = true;
	if (reasonError) return;
	const submitted = await modal.run(async () => {
		await onSubmit(reason.trim());
		return true;
	}, null);
	if (submitted) modal.settle();
}
</script>

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{description}</p>
	<ModalField
		{label}
		for={reasonId}
		required
		error={reasonError}
		errorId={reasonErrorId}
	>
		<ChipInput
			id={reasonId}
			aria-required="true"
			aria-describedby={reasonError ? reasonErrorId : undefined}
			{placeholder}
			maxlength={maxLength}
			error={reasonError !== null}
			disabled={modal.pending}
			bind:value={reason}
		/>
	</ModalField>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant={destructive ? 'destructive' : 'primary'}
			loading={modal.pending}
			onclick={() => void submit()}
		>
			{confirmLabel}
		</Chip>
	{/snippet}
</ModalFooter>
