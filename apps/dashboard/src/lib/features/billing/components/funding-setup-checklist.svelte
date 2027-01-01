<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import SetupChecklistCard from '#lib/components/detail/setup-checklist-card.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	currentSetupStep,
	type FundingSetupStep,
} from '#lib/features/billing/lib/funding/funding-setup.ts';
import Wallet from '~icons/keyline-icons/wallet-two-tone';
import AskBillingManager from './ask-billing-manager.svelte';

interface FundingSetupChecklistProps {
	steps: readonly FundingSetupStep[];
	canManage: boolean;
	signReason: string | null;
	onAction: (dialog: FundingDialog) => void;
}

let { steps, canManage, signReason, onAction }: FundingSetupChecklistProps =
	$props();

const current = $derived(currentSetupStep(steps));
const blockedReason = $derived(
	current?.dialog === FundingDialog.AutomaticPayments ? signReason : null
);
const position = $derived(current ? steps.indexOf(current) + 1 : steps.length);
</script>

<SetupChecklistCard
	icon={Wallet}
	title="Finish setting up billing"
	summary={`Step ${position} of ${steps.length}. Sandboxes and services start once you allow spending and add funds.`}
	{steps}
	{current}
>
	{#snippet actions()}
		{#if current}
			{#if current.dialog === null}
				<Chip variant="primary" href={current.href}>{current.action}</Chip>
			{:else if canManage}
				{const dialog = $derived(current.dialog)}
				<Chip
					variant="primary"
					disabledReason={blockedReason}
					onclick={() => onAction(dialog)}
				>
					{current.action}
				</Chip>
				{#if blockedReason}
					<Chip
						variant="secondary"
						onclick={() => onAction(FundingDialog.Deposit)}
					>
						Add funds
					</Chip>
				{/if}
			{:else}
				<AskBillingManager />
			{/if}
		{/if}
	{/snippet}
</SetupChecklistCard>
