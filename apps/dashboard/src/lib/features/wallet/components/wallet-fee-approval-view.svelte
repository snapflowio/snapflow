<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { PreparedWalletCall } from '@snapflow/sdk';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import type { WalletCallContracts } from '#lib/features/wallet/lib/wallet-call.ts';

interface WalletFeeApprovalViewProps extends ModalResult<boolean> {
	prepared: PreparedWalletCall;
	contracts: WalletCallContracts;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import WalletFeeApproval from './wallet-fee-approval.svelte';

let { prepared, contracts }: WalletFeeApprovalViewProps = $props();

const modal = useModal<boolean>();
</script>

<ModalHeader>Review and approve</ModalHeader>
<ModalBody>
	<WalletFeeApproval {prepared} {contracts} />
</ModalBody>
<ModalFooter cancelLabel={modals.base ? 'Back' : 'Cancel'}>
	{#snippet primary()}
		<Chip variant="primary" onclick={() => modal.settle(true)}>
			Approve with passkey
		</Chip>
	{/snippet}
</ModalFooter>
