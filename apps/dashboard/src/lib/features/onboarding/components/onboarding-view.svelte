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
	type OnboardingGoal,
	OnboardingStep,
	type UserOnboarding,
} from '@snapflow/api-client';

interface OnboardingViewProps {
	onboarding: UserOnboarding;
	goal: OnboardingGoal | null;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { MAIN_CONTENT_ID } from '#lib/components/layouts/main-content.ts';
import StepperLayout, {
	STEPPER_RING,
	type StepperRing,
} from '#lib/components/stepper/stepper-layout.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/overview/well-footer-link.ts';
import { ONBOARDING_STEPS, onboardingStepCopy } from '../lib/onboarding.ts';
import { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import DoneStep from './done-step.svelte';
import FirstRunStep from './first-run-step.svelte';
import GoalStep from './goal-step.svelte';
import RuntimeStep from './runtime-step.svelte';
import SkipSetupModal from './skip-setup-modal.svelte';

let { onboarding, goal }: OnboardingViewProps = $props();

const wizard = new OnboardingWizard(
	untrack(() => onboarding),
	untrack(() => goal)
);
const signingOut = createMutation(() => signOutMutationOptions());

const steps = $derived(
	ONBOARDING_STEPS.map((step, index) => {
		const copy = onboardingStepCopy(step, wizard.goal);
		return {
			title: copy.title,
			description: copy.description,
			ring: ringAt(index),
		};
	})
);
const current = $derived(onboardingStepCopy(wizard.step, wizard.goal));

const SKIP_OPTIONS = { size: ModalSize.Sm, closeOnOutside: true } as const;

function requestSkip(): void {
	void modals.open(SkipSetupModal, { onSkip: wizard.skip }, SKIP_OPTIONS);
}

function ringAt(index: number): StepperRing {
	if (index < wizard.index) return STEPPER_RING.Done;
	if (index === wizard.index) return STEPPER_RING.Current;
	return STEPPER_RING.Waiting;
}
</script>

{#snippet footer()}
	{#if wizard.step !== OnboardingStep.Done}
		<Chip
			variant="ghost"
			size="compact"
			class={WELL_FOOTER_LINK_CLASS}
			onclick={requestSkip}
			>Skip setup</Chip
		>
	{/if}
	<Chip
		variant="ghost"
		size="compact"
		class={WELL_FOOTER_LINK_CLASS}
		loading={signingOut.isPending}
		onclick={() => signingOut.mutate()}
	>
		Sign out
	</Chip>
{/snippet}

<div class="workspace-root flex h-dvh w-full bg-bg md:p-2">
	<main
		id={MAIN_CONTENT_ID}
		tabindex="-1"
		class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface-1 outline-none md:rounded-2xl md:border md:border-(--border-subtle) md:shadow-xs"
	>
		<div class="flex min-h-0 flex-1 overflow-y-auto">
			<div class="m-auto w-full max-w-6xl px-4 py-8 md:px-8">
				<StepperLayout
					title="Set up Snapflow"
					description="A few steps to get your first workload running. Skip any time and finish later from Home."
					{steps}
					currentIndex={wizard.index}
					heading={current.heading}
					lead={current.lead}
					{footer}
				>
					{#key wizard.step}
						{#if wizard.step === OnboardingStep.Goal}
							<GoalStep {wizard} />
						{:else if wizard.step === OnboardingStep.Runtime}
							<RuntimeStep {wizard} />
						{:else if wizard.step === OnboardingStep.FirstRun}
							<FirstRunStep {wizard} />
						{:else}
							<DoneStep {wizard} />
						{/if}
					{/key}
				</StepperLayout>
			</div>
		</div>
	</main>
</div>
