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
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import Rocket from '~icons/keyline-icons/rocket-two-tone';
import ServerIcon from '~icons/keyline-icons/server-two-tone';
import SquareTerminal from '~icons/keyline-icons/square-terminal-two-tone';

const GOAL_OPTIONS = [
	{
		value: OnboardingGoal.Deploy,
		title: 'Deploy an app or database',
		meta: 'From Git, a Docker image or a ready-made template',
		icon: Rocket,
	},
	{
		value: OnboardingGoal.Sandboxes,
		title: 'Run sandboxes from my code',
		meta: 'Isolated machines you create with the SDK and an API key',
		icon: SquareTerminal,
	},
	{
		value: OnboardingGoal.Host,
		title: 'Earn by hosting',
		meta: 'Rent out a machine you own and get paid in USDC',
		icon: ServerIcon,
	},
] as const satisfies readonly ChipRadioCard<OnboardingGoal>[];

const GOAL_REQUIRED_REASON = 'Pick what you want to do first';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import OnboardingActions from './onboarding-actions.svelte';

let { wizard }: { wizard: OnboardingWizard } = $props();
</script>

<ChipRadioCards
	label="What do you want to do first?"
	options={GOAL_OPTIONS}
	value={wizard.goal ?? undefined}
	onValueChange={wizard.choose}
/>
<OnboardingActions>
	<Chip
		variant="primary"
		disabledReason={wizard.goal === null ? GOAL_REQUIRED_REASON : undefined}
		onclick={wizard.next}
	>
		Continue
	</Chip>
</OnboardingActions>
