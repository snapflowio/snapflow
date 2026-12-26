<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import type { UsdcSend } from '#lib/features/wallet/state/usdc-send.svelte.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import FullAddress from './full-address.svelte';
import WalletFeeReview from './wallet-fee-review.svelte';

interface UsdcSendReviewProps {
	send: UsdcSend;
	feeMicroUsd: bigint;
	amountLabel: string;
}

let { send, feeMicroUsd, amountLabel }: UsdcSendReviewProps = $props();
</script>

{#if send.checksummedRecipient}
	<FullAddress label="To" address={send.checksummedRecipient} />
{/if}
{#if send.lookalike}
	<Notice
		tone="error"
		title={`This address looks like ${shortAddress(send.lookalike)} but is different. Check every character.`}
	/>
{/if}
<WalletFeeReview {feeMicroUsd}>
	{#if send.units !== null}
		<KeyValueRow
			align="end"
			label={amountLabel}
			value={formatUsd(send.units.toString())}
		/>
	{/if}
</WalletFeeReview>
