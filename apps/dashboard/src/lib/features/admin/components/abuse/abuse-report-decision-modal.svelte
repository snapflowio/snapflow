<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AbuseReportDecisionInput } from '#lib/api/admin/abuse-reports.ts';

type Decision = AbuseReportDecisionInput['body']['decision'];

const DecisionStep = {
	Choose: 'choose',
	Note: 'note',
} as const;

type DecisionStep = (typeof DecisionStep)[keyof typeof DecisionStep];

const CHOOSE_TITLE = 'Record decision';

interface AbuseReportDecisionModalProps {
	onDecide: (body: AbuseReportDecisionInput['body']) => Promise<unknown>;
}
</script>

<script lang="ts">
import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	ABUSE_REPORT_DECISION_DESCRIPTION,
	ABUSE_REPORT_DECISION_ICON,
	ABUSE_REPORT_DECISION_LABEL,
	ABUSE_REPORT_DECISION_TITLE,
	ABUSE_REPORT_DECISIONS,
} from '#lib/features/admin/lib/lists/abuse-reports-list.ts';

let { onDecide }: AbuseReportDecisionModalProps = $props();

const modal = useModal();
const noteId = $props.id();
const steps = new ModalSteps<DecisionStep>(DecisionStep.Choose);
let decision = $state<Decision | null>(null);
let note = $state('');
const title = $derived(
	steps.current === DecisionStep.Note && decision !== null
		? ABUSE_REPORT_DECISION_TITLE[decision]
		: CHOOSE_TITLE
);

modal.guard({ dirty: () => note.trim().length > 0 });

function choose(option: Decision): void {
	decision = option;
	steps.go(DecisionStep.Note);
}

async function submit(): Promise<void> {
	const chosen = decision;
	if (chosen === null) return;
	const decided = await modal.run(async () => {
		await onDecide({ decision: chosen, note: note.trim() || undefined });
		return true;
	}, null);
	if (decided) modal.settle();
}
</script>

{#snippet backAction()}
	<Chip variant="secondary" disabled={modal.pending} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader back={steps.canGoBack ? steps.back : undefined}
	>{title}</ModalHeader
>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === DecisionStep.Choose}
			<div class="flex flex-col gap-2">
				{#each ABUSE_REPORT_DECISIONS as option (option)}
					<ModalChoice
						icon={ABUSE_REPORT_DECISION_ICON[option]}
						title={ABUSE_REPORT_DECISION_LABEL[option]}
						meta={ABUSE_REPORT_DECISION_DESCRIPTION[option]}
						onSelect={() => choose(option)}
					/>
				{/each}
			</div>
		{:else}
			<ModalField label="Note (optional)" for={noteId}>
				<ChipTextarea
					id={noteId}
					placeholder="Only staff see this. Recorded in the audit log."
					maxlength={ABUSE_INTAKE_LIMITS.maximumTextLength}
					disabled={modal.pending}
					bind:value={note}
				/>
			</ModalField>
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === DecisionStep.Choose}
	<ModalFooter />
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={modal.pending}
				onclick={() => void submit()}
			>
				Record decision
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
