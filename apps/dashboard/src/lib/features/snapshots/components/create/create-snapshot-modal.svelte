<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NEXT_LABEL = 'Next';
const COMPLETE_LABEL = 'Create snapshot';
const FIRST_STEP = 0;
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { StepDirection } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { CREATE_SNAPSHOT_STEPS } from '#lib/features/snapshots/lib/create-snapshot-form.ts';
import {
	CreateSnapshotWizard,
	type CreateSnapshotWizardOptions,
} from '#lib/features/snapshots/state/create-snapshot-wizard.svelte.ts';
import CreateSnapshotReviewStep from './create-snapshot-review-step.svelte';
import CreateSnapshotRuntimeStep from './create-snapshot-runtime-step.svelte';
import CreateSnapshotSourceStep from './create-snapshot-source-step.svelte';

let { limits, onCreate, usage }: CreateSnapshotWizardOptions = $props();

const modal = useModal();
const wizard = new CreateSnapshotWizard(() => ({
	limits,
	usage,
	onCreate: async (snapshot) => {
		await onCreate(snapshot);
		modal.settle();
	},
}));
const form = wizard.form;
const isSubmitting = form.useSelector((state) => state.isSubmitting);
const pristine = form.useSelector((state) => state.isDefaultValue);
const current = $derived(CREATE_SNAPSHOT_STEPS[wizard.step]);
const pending = $derived(isSubmitting.current && wizard.isLastStep);
let direction = $state<StepDirection>(StepDirection.Forward);

modal.guard({
	pending: () => pending,
	dirty: () => !pristine.current,
});

function back(): void {
	if (pending || wizard.step === FIRST_STEP) return;
	direction = StepDirection.Backward;
	wizard.requestStep(wizard.step - 1);
}

function advance(): void {
	if (pending) return;
	direction = StepDirection.Forward;
	if (wizard.isLastStep) wizard.complete();
	else wizard.requestStep(wizard.step + 1);
}
</script>

<ModalHeader
	back={wizard.step > FIRST_STEP ? back : undefined}
	step={`${wizard.step + 1} of ${CREATE_SNAPSHOT_STEPS.length}`}
>
	{current?.title}
</ModalHeader>
<ModalBody>
	<ModalViewport key={current?.key ?? ''} {direction}>
		<div bind:this={wizard.fieldsElement} class="flex flex-col gap-y-6">
			{#if current?.key === 'source'}
				<CreateSnapshotSourceStep {form} />
			{:else if current?.key === 'runtime'}
				<CreateSnapshotRuntimeStep
					{form}
					gpuAvailable={wizard.gpuAvailable}
					gpuOptions={wizard.gpuOptions}
				/>
			{:else}
				<CreateSnapshotReviewStep values={wizard.values} />
			{/if}
		</div>
	</ModalViewport>
</ModalBody>
{#snippet backAction()}
	<Chip variant="secondary" disabled={pending} onclick={back}>Back</Chip>
{/snippet}

<ModalFooter secondary={wizard.step > FIRST_STEP ? backAction : undefined}>
	{#snippet primary()}
		<Chip variant="primary" loading={pending} onclick={advance}>
			{wizard.isLastStep ? COMPLETE_LABEL : NEXT_LABEL}
		</Chip>
	{/snippet}
</ModalFooter>
