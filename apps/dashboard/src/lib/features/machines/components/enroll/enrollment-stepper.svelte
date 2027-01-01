<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { watch } from 'runed';
import type { Snippet } from 'svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import StepperLayout, {
	STEPPER_RING,
	type StepperRing,
} from '#lib/components/stepper/stepper-layout.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import { EnrollmentStepStatus } from '#lib/features/machines/lib/enroll/enrollment-progress.ts';
import type { MachineEnrollment } from '#lib/features/machines/state/machine-enrollment.svelte.ts';
import PlugZap from '~icons/keyline-icons/plug-zap-two-tone';
import EnrollmentInstallCommand from './enrollment-install-command.svelte';
import EnrollmentProgressSection from './enrollment-progress-section.svelte';

interface EnrollmentStepperProps {
	enrollment: MachineEnrollment;
	title: string;
	description: string;
	footer?: Snippet;
}

let { enrollment, title, description, footer }: EnrollmentStepperProps =
	$props();

const created = $derived(enrollment.created);
const connected = $derived(enrollment.progress.length > 0);
const qualified = $derived(
	connected &&
		enrollment.progress.every((entry) =>
			entry.steps.every((step) => step.status === EnrollmentStepStatus.Done)
		)
);
const failed = $derived(
	enrollment.progress.some((entry) => entry.failure !== null)
);
const installRing: StepperRing = $derived.by(() => {
	if (created) return STEPPER_RING.Done;
	if (enrollment.create.isError) return STEPPER_RING.Failed;
	return STEPPER_RING.Current;
});
const connectRing: StepperRing = $derived.by(() => {
	if (connected) return STEPPER_RING.Done;
	return created ? STEPPER_RING.Current : STEPPER_RING.Waiting;
});
const qualifyRing: StepperRing = $derived.by(() => {
	if (qualified) return STEPPER_RING.Done;
	if (failed) return STEPPER_RING.Failed;
	return connected ? STEPPER_RING.Current : STEPPER_RING.Waiting;
});

const steps = $derived([
	{
		title: 'Install',
		description: 'Create the install command.',
		ring: installRing,
		body: installBody,
	},
	{
		title: 'Connect',
		description: 'Run the command on the machine.',
		ring: connectRing,
		body: connectBody,
	},
	{
		title: 'Qualify',
		description: 'It benchmarks itself, then waits for approval.',
		ring: qualifyRing,
		body: qualifyBody,
	},
]);
const currentIndex = $derived.by(() => {
	const index = steps.findIndex((step) => step.ring !== STEPPER_RING.Done);
	return index === -1 ? steps.length - 1 : index;
});
const current = $derived(steps[currentIndex]);
const failureMessage = $derived(
	enrollment.progress
		.filter((entry) => entry.failure !== null)
		.map((entry) => `${entry.machine.name}: ${entry.failure}`)
		.join('. ')
);

watch(
	() => failureMessage,
	(message) => {
		if (message) announcer.announce(message);
	},
	{ lazy: true }
);
</script>

{#snippet installBody()}
	<EnrollmentInstallCommand {enrollment} />
{/snippet}

{#snippet connectBody()}
	<EnrollmentInstallCommand {enrollment} />
	<StatusBlock
		icon={PlugZap}
		title="Waiting for the machine"
		description="Run the command on the machine. It appears here once it connects."
	/>
{/snippet}

{#snippet qualifyBody()}
	{#if connected}
		<EnrollmentProgressSection {enrollment} />
	{/if}
{/snippet}

{#if current}
	<StepperLayout
		{title}
		titleLevel={2}
		{description}
		{steps}
		{currentIndex}
		heading={current.title}
		lead={current.description}
		{footer}
	>
		{@render current.body()}
	</StepperLayout>
{/if}
