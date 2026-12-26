<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { PendingCaseAction } from '#lib/features/admin/state/abuse-report-actions.svelte.ts';

interface AbuseCaseActionModalProps {
	pendingAction: PendingCaseAction;
	onApply: (note: string | undefined) => Promise<unknown>;
}
</script>

<script lang="ts">
import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { abuseCaseOwner } from '#lib/features/admin/lib/lists/abuse-cases-list.ts';
import {
	ABUSE_CASE_ACTION_DESCRIPTION,
	ABUSE_CASE_ACTION_LABEL,
	isDestructiveCaseAction,
} from '#lib/features/admin/lib/lists/abuse-reports-list.ts';

let { pendingAction, onApply }: AbuseCaseActionModalProps = $props();

const modal = useModal();
const noteId = $props.id();
let note = $state('');
const destructive = $derived(isDestructiveCaseAction(pendingAction.action));

modal.guard({ dirty: () => note.trim().length > 0 });

async function submit(): Promise<void> {
	const applied = await modal.run(async () => {
		await onApply(note.trim() || undefined);
		return true;
	}, null);
	if (applied) modal.settle();
}
</script>

<ModalHeader>{ABUSE_CASE_ACTION_LABEL[pendingAction.action]}</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">
		<strong class="font-medium text-(--text-primary)"
			>{abuseCaseOwner(pendingAction.abuseCase)}</strong
		>
		of organization
		<strong class="font-medium text-(--text-primary)"
			>{pendingAction.abuseCase.organizationId}</strong
		>.
		<span class={destructive ? 'text-(--text-error)' : undefined}
			>{ABUSE_CASE_ACTION_DESCRIPTION[pendingAction.action]}</span
		>
	</p>
	<ModalField label="Note (optional)" for={noteId}>
		<ChipTextarea
			id={noteId}
			placeholder="Recorded in the case history and audit log"
			maxlength={ABUSE_INTAKE_LIMITS.maximumTextLength}
			disabled={modal.pending}
			bind:value={note}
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
			Apply
		</Chip>
	{/snippet}
</ModalFooter>
