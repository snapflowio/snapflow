<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { OnboardingGoal } from '@snapflow/api-client';
import { STEPPER_RING } from '#lib/components/stepper/stepper-layout.svelte';
import { Path } from '#lib/routing/paths.ts';

interface NextStep {
	title: string;
	description: string;
	path: Path;
}

const INVITE_STEP: NextStep = {
	title: 'Invite your team',
	description: 'Members share projects, machines and the team wallet.',
	path: Path.MEMBERS,
};

const SPEND_LIMIT_STEP: NextStep = {
	title: 'Check your spend limit',
	description:
		'New teams start with a monthly spend limit that stops new starts once reached. You can change this.',
	path: Path.BILLING,
};

const NEXT_STEPS = {
	[OnboardingGoal.Deploy]: [
		{
			title: 'Add a custom domain',
			description:
				'Point a domain you own at any service. HTTPS is set up for you.',
			path: Path.OVERVIEW_DOMAINS,
		},
		SPEND_LIMIT_STEP,
		INVITE_STEP,
	],
	[OnboardingGoal.Sandboxes]: [
		{
			title: 'Watch your sandboxes',
			description: 'Every sandbox your code creates is listed with its usage.',
			path: Path.SANDBOXES,
		},
		SPEND_LIMIT_STEP,
		INVITE_STEP,
	],
	[OnboardingGoal.Host]: [
		{
			title: 'Watch your machines',
			description: 'Health, utilization and what is running on each one.',
			path: Path.MACHINES,
		},
		{
			title: 'Review your rates',
			description: 'The defaults follow the market. Change them any time.',
			path: Path.HOST_PRICING,
		},
		{
			title: 'Track your earnings',
			description: 'What each machine earned and when it pays out.',
			path: Path.EARNINGS,
		},
	],
} as const satisfies Record<OnboardingGoal, readonly NextStep[]>;
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import { resolvePath } from '#lib/routing/paths.ts';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import OnboardingActions from './onboarding-actions.svelte';
import OnboardingTask from './onboarding-task.svelte';
import OnboardingTaskList from './onboarding-task-list.svelte';

let { wizard }: { wizard: OnboardingWizard } = $props();

const steps = $derived(NEXT_STEPS[wizard.goal ?? OnboardingGoal.Deploy]);
</script>

<OnboardingTaskList label="Next steps">
	{#each steps as step (step.path)}
		<OnboardingTask
			ring={STEPPER_RING.Waiting}
			title={step.title}
			description={step.description}
		>
			{#snippet action()}
				<Chip
					variant="secondary"
					size="compact"
					disabled={wizard.finishing}
					aria-label={`Open: ${step.title}`}
					onclick={() => wizard.finish(resolvePath(step.path))}
				>
					Open
				</Chip>
			{/snippet}
		</OnboardingTask>
	{/each}
</OnboardingTaskList>
<OnboardingActions back={wizard.back}>
	<Chip
		variant="primary"
		loading={wizard.finishing}
		onclick={() => wizard.finish()}
	>
		Go to dashboard
	</Chip>
</OnboardingActions>
