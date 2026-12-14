<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import type { PublicSettlementConfig } from '@snapflow/api-client';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import ReceiveUsdcDetails from './receive-usdc-details.svelte';

interface ReceiveUsdcModalProps {
	open?: boolean;
	address: string;
	chainId: PublicSettlementConfig['chainId'];
}

let {
	open = $bindable(false),
	address,
	chainId,
}: ReceiveUsdcModalProps = $props();

const clipboard = new CopyToClipboard();

function close(): void {
	open = false;
}
</script>

<ChipModal bind:open srTitle="Receive USDC">
	<ChipModalHeader onClose={close}>Receive USDC</ChipModalHeader>
	<ChipModalBody>
		<ReceiveUsdcDetails {address} {chainId} />
	</ChipModalBody>
	<ChipModalFooter onCancel={close} cancelLabel="Done">
		{#snippet primaryAction()}
			<Chip
				variant="primary"
				leftIcon={clipboard.copied ? Check : Copy}
				onclick={() => void clipboard.copy(address)}
			>
				{clipboard.label('Copy address')}
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>
