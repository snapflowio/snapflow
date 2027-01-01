<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AutoSweep } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	disableAutoSweepMutationOptions,
	enableAutoSweepMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	AUTO_SWEEP_SETUP,
	autoSweepStatus,
} from '#lib/features/billing/lib/funding/auto-sweep.ts';
import { withNote } from '#lib/features/billing/lib/funding/payment-status.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import Power from '~icons/keyline-icons/power-two-tone';
import PaymentRow from './payment-row.svelte';

const LABEL = 'Move wallet USDC to balance';

interface AutoSweepRowProps {
	funding: BillingFunding;
	sweep: AutoSweep;
	signReason: string | null;
}

let { funding, sweep, signReason }: AutoSweepRowProps = $props();

const turnOn = createMutation(() => enableAutoSweepMutationOptions());
const turnOff = createMutation(() => disableAutoSweepMutationOptions());

const status = $derived(autoSweepStatus(sweep));
const info = $derived(
	sweep.enabled && !sweep.failure
		? withNote(funding.depositLimit?.automationNote ?? null, status.info)
		: status.info
);
const actions = $derived<ResourceRowAction[]>([
	{
		label: 'Turn off',
		icon: Power,
		destructive: true,
		visible: funding.canManage && sweep.enabled,
		disabledReason: signReason ?? undefined,
		onSelect: disable,
	},
]);

function enable(): void {
	if (!funding.signing || turnOn.isPending) return;
	turnOn.mutate({ funder: funding.source.funder, setup: AUTO_SWEEP_SETUP });
}

function disable(): void {
	if (!funding.signing) return;
	void confirm({
		title: 'Stop moving wallet USDC',
		text: [
			'USDC sent to the team wallet stays there instead of moving to your balance. ',
			{
				text: 'Sandboxes and services cannot spend it until you turn this on again or deposit it.',
				error: true,
			},
		],
		confirmLabel: 'Turn off',
		tone: ConfirmTone.Danger,
		action: () => turnOff.mutateAsync({ funder: funding.source.funder }),
	});
}
</script>

<PaymentRow
	label={LABEL}
	description="Moves USDC sent to the team wallet into your balance."
	{info}
	{status}
	{actions}
>
	{#if funding.canManage && !sweep.enabled}
		<Chip
			size="compact"
			variant="secondary"
			loading={turnOn.isPending}
			aria-label={`Turn on: ${LABEL}`}
			disabledReason={signReason}
			onclick={enable}
		>
			Turn on
		</Chip>
	{/if}
</PaymentRow>
