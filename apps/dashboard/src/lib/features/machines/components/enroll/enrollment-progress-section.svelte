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
	STEPPER_RING,
	type StepperRing,
} from '#lib/components/stepper/stepper-layout.svelte';
import { EnrollmentStepStatus } from '#lib/features/machines/lib/enroll/enrollment-progress.ts';

export const ENROLLMENT_STEP_RINGS = {
	[EnrollmentStepStatus.Done]: STEPPER_RING.Done,
	[EnrollmentStepStatus.Current]: STEPPER_RING.Current,
	[EnrollmentStepStatus.Waiting]: STEPPER_RING.Waiting,
	[EnrollmentStepStatus.Failed]: STEPPER_RING.Failed,
} as const satisfies Record<EnrollmentStepStatus, StepperRing>;
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import {
	awaitsListing,
	EnrollmentFailureAction,
} from '#lib/features/machines/lib/enroll/enrollment-progress.ts';
import { machineRatesHref } from '#lib/features/machines/lib/listing/machine-listing-link.ts';
import type { MachineEnrollment } from '#lib/features/machines/state/machine-enrollment.svelte.ts';
import { resolve } from '$app/paths';

interface EnrollmentProgressSectionProps {
	enrollment: MachineEnrollment;
}

let { enrollment }: EnrollmentProgressSectionProps = $props();
</script>

<ul class="flex flex-col gap-2">
	{#each enrollment.progress as entry (entry.machine.id)}
		<li class="flex flex-col gap-3 rounded-xl bg-surface-3 px-5 py-4">
			<div class="flex items-center justify-between gap-3">
				<a
					href={resolve('/(app)/(dashboard)/machines/[machineId]', {
						machineId: entry.machine.id,
					})}
					class="truncate font-medium text-(--text-primary) text-sm underline-offset-4 hover-hover:underline"
				>
					{entry.machine.name}
				</a>
				{#if entry.failure}
					<div class="flex shrink-0 items-center gap-1.5">
						{#each entry.failureActions as action (action)}
							{#if action === EnrollmentFailureAction.RetryBenchmark}
								{#if enrollment.canRequestBenchmark}
									<Chip
										size="compact"
										loading={enrollment.requestBenchmark.isPending}
										aria-label={`Retry benchmark on ${entry.machine.name}`}
										onclick={() =>
											enrollment.requestBenchmark.mutate(entry.machine.id)}
									>
										Retry benchmark
									</Chip>
								{/if}
							{:else}
								<Chip
									size="compact"
									aria-label={`View health of ${entry.machine.name}`}
									href={resolve(
										'/(app)/(dashboard)/machines/[machineId]/health',
										{
											machineId: entry.machine.id,
										}
									)}
								>
									View health
								</Chip>
							{/if}
						{/each}
					</div>
				{:else if awaitsListing(entry.machine)}
					<Chip
						size="compact"
						href={machineRatesHref(entry.machine.id)}
						aria-label={`Set rates for ${entry.machine.name}`}
					>
						Set rates
					</Chip>
				{/if}
			</div>
			<ol class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
				{#each entry.steps as step (step.label)}
					{const ring = $derived(ENROLLMENT_STEP_RINGS[step.status])}
					<li>
						<StatusLabel
							label={step.label}
							shape={ring.shape}
							tone={ring.tone}
							live={ring.live}
						/>
						<span class="sr-only">{ring.label}</span>
					</li>
				{/each}
			</ol>
			{#if entry.failure}
				<p class="text-(--text-error) text-xs">{entry.failure}</p>
			{/if}
		</li>
	{/each}
</ul>
