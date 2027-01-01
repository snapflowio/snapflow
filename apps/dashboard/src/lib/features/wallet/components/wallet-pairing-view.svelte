<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

const PAIRING_QR_SIZE_PX = 220;

interface WalletPairingViewProps extends ModalResult<boolean> {
	connected: ConnectedWallet;
	finished: Promise<void>;
}
</script>

<script lang="ts">
import { untrack } from 'svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import QrCode from '#lib/components/ui/qr-code.svelte';
import type { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import Smartphone from '~icons/keyline-icons/smartphone-two-tone';

let { connected, finished }: WalletPairingViewProps = $props();

const modal = useModal<boolean>();
untrack(() => void finished.then(() => modal.settle(true)));
</script>

<ModalHeader>Connect a phone wallet</ModalHeader>
<ModalBody>
	{#if connected.pairingUri}
		{@const uri = connected.pairingUri}
		<ModalField
			label="Scan with a WalletConnect wallet, such as MetaMask, Rainbow, Trust or Safe"
		>
			<QrCode
				value={uri}
				label="WalletConnect pairing QR code"
				size={PAIRING_QR_SIZE_PX}
			/>
		</ModalField>
		<div class="flex flex-wrap items-center gap-2">
			<Chip href={uri} leftIcon={Smartphone}>Open wallet app</Chip>
			<span class="text-(--text-muted) text-xs">
				On this phone? Open the wallet directly.
			</span>
		</div>
		<ChipCopyInput
			value={uri}
			class="font-mono"
			copyLabel="Copy pairing link"
			aria-label="WalletConnect pairing link"
		/>
	{/if}
</ModalBody>
<ModalFooter cancelLabel={modals.base ? 'Back' : 'Cancel'} />
