<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type ResolveVerificationReview,
	type VerificationReview,
	VerificationReviewOutcome,
} from '@snapflow/api-client';
import { RESOLUTION_REASON_MAXIMUM_LENGTH } from '@snapflow/schemas/machine/constants/machine-review.constants';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';
import HandCoins from '~icons/keyline-icons/hand-coins-two-tone';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';

const CHOOSE_TITLE = 'Resolve review';
const REASON_REQUIRED = 'A reason is required';

const OUTCOMES = [
	VerificationReviewOutcome.Cleared,
	VerificationReviewOutcome.Forfeited,
	VerificationReviewOutcome.Delisted,
] as const satisfies readonly VerificationReviewOutcome[];

const OUTCOME_CHOICES = {
	[VerificationReviewOutcome.Cleared]: {
		icon: ShieldCheck,
		label: 'Clear',
		title: 'Clear the machine',
		description: 'Lift the restriction. Locked earnings unlock as normal.',
	},
	[VerificationReviewOutcome.Forfeited]: {
		icon: HandCoins,
		label: 'Failed supply',
		title: 'Record failed supply',
		description:
			'Keep it restricted. Refund the affected charges under Refunds; the host part comes from its locked earnings.',
	},
	[VerificationReviewOutcome.Delisted]: {
		icon: Ban,
		label: 'Delist',
		title: 'Delist the machine',
		description: 'Remove the machine from the marketplace.',
	},
} as const satisfies Record<
	VerificationReviewOutcome,
	{ icon: IconComponent; label: string; title: string; description: string }
>;

const ResolutionStep = {
	Choose: 'choose',
	Reason: 'reason',
} as const;

type ResolutionStep = (typeof ResolutionStep)[keyof typeof ResolutionStep];

interface ReviewResolutionModalProps {
	review: VerificationReview;
	onResolve: (resolution: ResolveVerificationReview) => Promise<unknown>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { VERIFICATION_REVIEW_KIND_LABELS } from '#lib/features/admin/lib/verification-review.ts';

let { review, onResolve }: ReviewResolutionModalProps = $props();

const modal = useModal();
const reasonId = $props.id();
const reasonErrorId = `${reasonId}-error`;
const steps = new ModalSteps<ResolutionStep>(ResolutionStep.Choose);
let outcome = $state<VerificationReviewOutcome | null>(null);
let reason = $state('');
let validating = $state(false);
const reasonError = $derived(
	validating && !reason.trim() ? REASON_REQUIRED : null
);
const chosen = $derived(
	steps.current === ResolutionStep.Reason && outcome !== null
		? OUTCOME_CHOICES[outcome]
		: null
);
const title = $derived(chosen?.title ?? CHOOSE_TITLE);
const destructive = $derived(outcome !== VerificationReviewOutcome.Cleared);

modal.guard({ dirty: () => reason.trim().length > 0 });

function choose(option: VerificationReviewOutcome): void {
	outcome = option;
	validating = false;
	steps.go(ResolutionStep.Reason);
}

async function submit(): Promise<void> {
	const selected = outcome;
	if (selected === null) return;
	validating = true;
	if (reasonError) return;
	const resolved = await modal.run(async () => {
		await onResolve({ outcome: selected, reason: reason.trim() });
		return true;
	}, null);
	if (resolved) modal.settle();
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
		{#if steps.current === ResolutionStep.Choose}
			<p class="wrap-break-word text-(--text-muted) text-sm">
				<strong class="font-medium text-(--text-primary)"
					>{VERIFICATION_REVIEW_KIND_LABELS[review.kind]}</strong
				>
				on machine
				<strong class="font-medium text-(--text-primary)"
					>{review.machineId}</strong
				>.
			</p>
			<div class="flex flex-col gap-2">
				{#each OUTCOMES as option (option)}
					<ModalChoice
						icon={OUTCOME_CHOICES[option].icon}
						title={OUTCOME_CHOICES[option].label}
						meta={OUTCOME_CHOICES[option].description}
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
				<ChipInput
					id={reasonId}
					aria-required="true"
					aria-describedby={reasonError ? reasonErrorId : undefined}
					placeholder="Recorded in the audit log"
					maxlength={RESOLUTION_REASON_MAXIMUM_LENGTH}
					error={reasonError !== null}
					disabled={modal.pending}
					bind:value={reason}
				/>
			</ModalField>
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === ResolutionStep.Choose}
	<ModalFooter />
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant={destructive ? 'destructive' : 'primary'}
				loading={modal.pending}
				onclick={() => void submit()}
			>
				{chosen?.label}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
