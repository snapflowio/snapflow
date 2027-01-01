<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { PublicSettlementConfig } from '@snapflow/api-client';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import ReceiveUsdcDetails from './receive-usdc-details.svelte';

interface ReceiveUsdcModalProps {
	address: string;
	chainId: PublicSettlementConfig['chainId'];
}

let { address, chainId }: ReceiveUsdcModalProps = $props();

const clipboard = new CopyToClipboard();
</script>

<ModalHeader>Receive USDC</ModalHeader>
<ModalBody>
	<ReceiveUsdcDetails {address} {chainId} />
</ModalBody>
<ModalFooter cancelLabel="Done">
	{#snippet primary()}
		<Chip
			variant="primary"
			leftIcon={clipboard.copied ? Check : Copy}
			onclick={() => void clipboard.copy(address)}
		>
			{clipboard.label('Copy address')}
		</Chip>
	{/snippet}
</ModalFooter>
