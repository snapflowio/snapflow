<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ADDRESS_QR_SIZE_PX = 144;
</script>

<script lang="ts">
import type { PublicSettlementConfig } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import AddressDisplay from '#lib/components/ui/address/address-display.svelte';
import QrCode from '#lib/components/ui/qr-code.svelte';
import {
	BASE_USDC_EXCHANGES,
	EXCHANGES_WITHOUT_BASE,
	supportsExchangeWithdrawals,
} from '#lib/features/wallet/lib/exchanges.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';

interface ReceiveUsdcDetailsProps {
	address: string;
	chainId: PublicSettlementConfig['chainId'];
	children?: Snippet;
}

let { address, chainId, children }: ReceiveUsdcDetailsProps = $props();

const networkName = $derived(settlementChain(chainId).name);
const exchangesInfo = $derived(
	`Withdraw USDC from your exchange, choose the ${networkName} network and paste this address. ${EXCHANGES_WITHOUT_BASE.join(', ')} can't send USDC on ${networkName} yet.`
);
</script>

<div class="flex flex-col items-center gap-3 py-1">
	<QrCode
		value={address}
		label="Wallet address QR code"
		size={ADDRESS_QR_SIZE_PX}
	/>
	<AddressDisplay value={address} form="full" />
	<p class="text-center text-(--text-secondary) text-sm">
		{`Send only USDC on ${networkName}. Other tokens, or USDC on another network, are lost.`}
	</p>
	{@render children?.()}
</div>
{#if supportsExchangeWithdrawals(chainId)}
	<div class="flex flex-col gap-1">
		<div class="flex items-center gap-1.5">
			<span class="font-medium text-(--text-subtle) text-xs"
				>From an exchange</span
			>
			<InfoTooltip content={exchangesInfo} />
		</div>
		<ul class="flex flex-col">
			{#each BASE_USDC_EXCHANGES as exchange (exchange.name)}
				<li class="flex h-7 items-center justify-between gap-3 text-sm">
					<span class="text-(--text-body)">{exchange.name}</span>
					<span class="text-(--text-muted)">{exchange.fee}</span>
				</li>
			{/each}
		</ul>
	</div>
{/if}
