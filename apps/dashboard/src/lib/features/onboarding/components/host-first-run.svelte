<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { STEPPER_RING } from '#lib/components/stepper/stepper-layout.svelte';
</script>

<script lang="ts">
import { HostTaxStatus } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { hostEarningsQueryOptions } from '#lib/api/settlement/host-earnings.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { openPayoutWalletChange } from '#lib/features/earnings/lib/earnings-dialogs.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';
import type { OnboardingWizard } from '../state/onboarding-wizard.svelte.ts';
import OnboardingActions from './onboarding-actions.svelte';
import OnboardingTask from './onboarding-task.svelte';
import OnboardingTaskList from './onboarding-task-list.svelte';

const NO_PAYOUT_PERMISSION_REASON = "Your role can't manage payouts";

let { wizard }: { wizard: OnboardingWizard } = $props();

const payout = new HostPayoutReadiness();
const earnings = createQuery(() => ({
	...hostEarningsQueryOptions(),
	enabled: payout.canRead,
}));
const taxFormRequired = $derived(
	earnings.data?.taxStatus === HostTaxStatus.FormRequired
);
</script>

<OnboardingTaskList label="Get paid">
	<OnboardingTask
		ring={payout.ready ? STEPPER_RING.Done : STEPPER_RING.Current}
		title="Set a payout wallet"
		description="Earnings in USDC go here. Machines can be listed once it is set."
	>
		{#snippet action()}
			<Chip
				variant="secondary"
				size="compact"
				disabledReason={payout.canManage
					? undefined
					: NO_PAYOUT_PERMISSION_REASON}
				onclick={() => openPayoutWalletChange(() => payout.wallet)}
			>
				{payout.wallet ? 'Change wallet' : 'Set wallet'}
			</Chip>
		{/snippet}
	</OnboardingTask>
	{#if taxFormRequired}
		<OnboardingTask
			ring={STEPPER_RING.Current}
			title="Send a tax form"
			description="Snapflow holds payouts until your tax form is in. Earnings keep adding up meanwhile."
		>
			{#snippet action()}
				<Chip variant="secondary" size="compact" href={resolve(Path.HOST_TAX)}>
					Send tax form
				</Chip>
			{/snippet}
		</OnboardingTask>
	{/if}
</OnboardingTaskList>
<OnboardingActions back={wizard.back}>
	<Chip variant="primary" onclick={wizard.next}>Continue</Chip>
</OnboardingActions>
