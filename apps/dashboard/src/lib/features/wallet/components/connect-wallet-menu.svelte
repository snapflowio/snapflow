<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Connector } from '@wagmi/core';
import { watch } from 'runed';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuLabel from '#lib/components/ui/dropdown-menu/dropdown-menu-label.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import WalletPairingView from '#lib/features/wallet/components/wallet-pairing-view.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import type { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import { walletFailure } from '#lib/integrations/wallet/wallet-error.ts';
import WalletIcon from '~icons/keyline-icons/wallet-two-tone';

interface ConnectWalletMenuProps {
	connected: ConnectedWallet;
}

let { connected }: ConnectWalletMenuProps = $props();

const DISCONNECTED_MESSAGE = 'Wallet disconnected';
const PAIRING_OPTIONS = { size: ModalSize.Sm } as const;

watch(
	() => connected.address,
	(address) =>
		announcer.announce(
			address
				? `Wallet ${shortAddress(address)} connected`
				: DISCONNECTED_MESSAGE
		),
	{ lazy: true }
);

async function run(action: () => Promise<unknown>, failure: string) {
	try {
		await action();
	} catch (error) {
		const title = walletFailure(failure)(error);
		if (title) showApiError(error, title);
	}
}

function showPairing(finished: Promise<void>): void {
	void modals
		.interrupt(WalletPairingView, { connected, finished }, PAIRING_OPTIONS)
		.then((paired) => {
			if (paired !== true) cancelPairing();
		});
}

function choose(connector: Connector): void {
	void run(
		() => connected.connect(connector, showPairing),
		'Could not connect the wallet'
	);
}

function cancelPairing(): void {
	void run(connected.cancelPairing, 'Could not cancel the connection');
}
</script>

{#if connected.connected}
	{#if !connected.onSettlementChain}
		<Chip
			variant="primary"
			onclick={() =>
				void run(connected.switchNetwork, 'Could not switch the network')}
		>
			{`Switch to ${connected.networkName}`}
		</Chip>
	{/if}
	<Chip
		onclick={() =>
			void run(connected.disconnect, 'Could not disconnect the wallet')}
	>
		Disconnect
	</Chip>
{:else}
	<DropdownMenu>
		<DropdownMenuTrigger disabled={connected.connecting}>
			{#snippet child({ props })}
				<Chip
					loading={connected.connecting}
					{...props}
					leftIcon={WalletIcon}
					disabled={connected.connecting}
				>
					Connect wallet
				</Chip>
			{/snippet}
		</DropdownMenuTrigger>
		<DropdownMenuContent align="end">
			{#each connected.connectors as connector (connector.uid)}
				<DropdownMenuItem onSelect={() => choose(connector)}>
					{#if connector.icon}
						<img src={connector.icon} alt="" class="size-4 shrink-0 rounded-sm">
					{:else}
						<WalletIcon />
					{/if}
					<span class={MENU_LABEL_CLASS}>{connector.name}</span>
				</DropdownMenuItem>
			{:else}
				<DropdownMenuLabel>No browser wallet found</DropdownMenuLabel>
			{/each}
		</DropdownMenuContent>
	</DropdownMenu>
{/if}
