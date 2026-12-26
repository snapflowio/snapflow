<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { HostEarningsSummary } from '@snapflow/api-client';

const WITHDRAW_FAILED = 'Could not start the withdrawal';

interface WithdrawEarningsModalProps {
	summary: HostEarningsSummary;
	walletAddress: string;
	onWithdraw: () => Promise<unknown>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Money from '#lib/components/ui/money.svelte';
import FullAddress from '#lib/features/wallet/components/full-address.svelte';
import { formatUsd } from '#lib/utils/usd.ts';

let { summary, walletAddress, onWithdraw }: WithdrawEarningsModalProps =
	$props();

const modal = useModal();
const withdrawal = $derived(summary.withdrawal);
const partial = $derived(
	BigInt(withdrawal.amountMicroUsd) < BigInt(summary.availableMicroUsd)
);

async function withdraw(): Promise<void> {
	let started = false;
	await modal.run(async () => {
		await onWithdraw();
		started = true;
	}, WITHDRAW_FAILED);
	if (started) modal.settle();
}
</script>

<ModalHeader>Withdraw earnings</ModalHeader>
<ModalBody>
	<p class="text-(--text-secondary) text-sm">
		Snapflow sends
		<Money microUsd={withdrawal.amountMicroUsd} />
		to your payout wallet and pays the network fee. It usually arrives within a
		few minutes.
	</p>
	<FullAddress label="Payout wallet" address={walletAddress} />
	{#if partial}
		<p class="text-(--text-muted) text-sm">
			{`The rest of your ${formatUsd(summary.availableMicroUsd)} stays withdrawable. It belongs to machines that hold less than ${formatUsd(withdrawal.minimumMicroUsd)} or do not pay this wallet yet.`}
		</p>
	{/if}
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			onclick={() => void withdraw()}
		>
			Withdraw now
		</Chip>
	{/snippet}
</ModalFooter>
