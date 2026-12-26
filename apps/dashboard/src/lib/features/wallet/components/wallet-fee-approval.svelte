<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { PreparedWalletCall } from '@snapflow/sdk';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import WalletFeeReview from '#lib/features/wallet/components/wallet-fee-review.svelte';
import {
	type WalletCallContracts,
	walletCallActions,
} from '#lib/features/wallet/lib/wallet-call.ts';

interface WalletFeeApprovalProps {
	prepared: PreparedWalletCall;
	contracts: WalletCallContracts;
}

let { prepared, contracts }: WalletFeeApprovalProps = $props();

const actions = $derived(
	walletCallActions(prepared.transaction.call, contracts)
);
</script>

<WalletFeeReview feeMicroUsd={prepared.transaction.feeMicroUsd}>
	{#each actions as action, index (index)}
		<KeyValueRow align="end" label="Action" value={action.label} />
		{#if action.detail}
			<KeyValueRow
				align="end"
				label={action.detailLabel}
				value={action.detail}
			/>
		{/if}
	{:else}
		<KeyValueRow
			align="end"
			label="Action"
			value="Not recognized: decline unless you started it"
		/>
	{/each}
</WalletFeeReview>
