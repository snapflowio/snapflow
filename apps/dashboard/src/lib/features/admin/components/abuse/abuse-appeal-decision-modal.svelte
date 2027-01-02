<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	AbuseAppealDecision,
	AbuseAppealRecord,
} from '@snapflow/api-client';
import type { AbuseAppealDecisionInput } from '#lib/api/admin/abuse-cases.ts';

const DecisionStep = {
	Choose: 'choose',
	Reason: 'reason',
} as const;

type DecisionStep = (typeof DecisionStep)[keyof typeof DecisionStep];

const CHOOSE_TITLE = 'Decide appeal';

interface AbuseAppealDecisionModalProps {
	appeal: AbuseAppealRecord;
	onDecide: (body: AbuseAppealDecisionInput['body']) => Promise<unknown>;
}
</script>

<script lang="ts">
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
	ABUSE_APPEAL_DECISION_DESCRIPTION,
	ABUSE_APPEAL_DECISION_ICON,
	ABUSE_APPEAL_DECISION_LABEL,
	ABUSE_APPEAL_DECISIONS,
	appealDecisionReasonSchema,
} from '#lib/features/admin/lib/abuse-case-review.ts';

let { appeal, onDecide }: AbuseAppealDecisionModalProps = $props();

const modal = useModal();
const reasonId = $props.id();
const reasonErrorId = `${reasonId}-error`;
const steps = new ModalSteps<DecisionStep>(DecisionStep.Choose);
let decision = $state<AbuseAppealDecision | null>(null);
let reason = $state('');
let reasonError = $state<string | null>(null);
const title = $derived(
	steps.current === DecisionStep.Reason && decision !== null
		? ABUSE_APPEAL_DECISION_LABEL[decision]
		: CHOOSE_TITLE
);

modal.guard({ dirty: () => reason.trim().length > 0 });

function choose(option: AbuseAppealDecision): void {
	decision = option;
	steps.go(DecisionStep.Reason);
}

async function submit(): Promise<void> {
	const chosen = decision;
	if (chosen === null) return;
	const parsed = appealDecisionReasonSchema.safeParse(reason);
	if (!parsed.success) {
		reasonError = parsed.error.issues[0]?.message ?? null;
		return;
	}
	reasonError = null;
	const decided = await modal.run(async () => {
		await onDecide({ decision: chosen, reason: parsed.data });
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
			<p
				class="wrap-break-word whitespace-pre-wrap text-(--text-muted) text-sm"
			>
				{appeal.text}
			</p>
			<div class="flex flex-col gap-2">
				{#each ABUSE_APPEAL_DECISIONS as option (option)}
					<ModalChoice
						icon={ABUSE_APPEAL_DECISION_ICON[option]}
						title={ABUSE_APPEAL_DECISION_LABEL[option]}
						meta={ABUSE_APPEAL_DECISION_DESCRIPTION[option]}
						onSelect={() => choose(option)}
					/>
				{/each}
			</div>
		{:else}
			<ModalField
				label="Reason"
				for={reasonId}
				required
				error={reasonError}
				errorId={reasonErrorId}
			>
				<ChipTextarea
					id={reasonId}
					aria-required="true"
					aria-describedby={reasonError ? reasonErrorId : undefined}
					placeholder="Shown to the organization on the case page"
					disabled={modal.pending}
					error={reasonError !== null}
					bind:value={reason}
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
