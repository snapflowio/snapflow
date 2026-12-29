<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { getPublicConfig } from '#lib/api/public-config.ts';
import { enableAutoSweepMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { AUTO_SWEEP_SETUP } from '#lib/features/billing/lib/funding/auto-sweep.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import ReceiveUsdcDetails from '#lib/features/wallet/components/receive-usdc-details.svelte';
import { formatUsd } from '#lib/utils/usd.ts';

interface AddFundsTransferProps {
	funding: BillingFunding;
	address: string;
}

let { funding, address }: AddFundsTransferProps = $props();

const settlement = getPublicConfig().settlement;
const turnOn = createMutation(() => enableAutoSweepMutationOptions());
const sweep = $derived(funding.account.data?.autoSweep ?? null);
const moving = $derived(Boolean(sweep?.enabled && sweep.terms));
const movesAt = $derived(
	sweep?.terms
		? BigInt(sweep.terms.reserve) + BigInt(sweep.terms.minAmount)
		: 0n
);
const signReason = $derived(funding.signReason);

function enable(): void {
	if (!funding.signing || turnOn.isPending) return;
	turnOn.mutate({ funder: funding.source.funder, setup: AUTO_SWEEP_SETUP });
}
</script>

<ReceiveUsdcDetails {address} chainId={settlement.chainId}>
	{#if moving && sweep?.terms}
		<p class="text-center text-(--text-muted) text-sm">
			{`It reaches your balance on its own once the wallet holds ${formatUsd(movesAt.toString())} or more. ${formatUsd(sweep.terms.reserve)} stays behind to pay network fees.`}
		</p>
	{/if}
</ReceiveUsdcDetails>
{#if !moving}
	<Notice
		tone="warning"
		title="USDC sent here won't reach your balance yet"
		description="This address is your team wallet. Turn on moving so new USDC goes to your balance on its own."
	>
		{#snippet action()}
			<Chip
				size="compact"
				variant="secondary"
				loading={turnOn.isPending}
				disabledReason={signReason}
				onclick={enable}
			>
				Turn on
			</Chip>
		{/snippet}
	</Notice>
{/if}
