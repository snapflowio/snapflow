<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CHANGE_INFO =
	'Machines switch to the new payout address when the waiting period ends. Only the current payout wallet can cancel the change.';
const UNAPPROVED_INFO =
	'A change goes to an address that is not your payout wallet. If you did not make it, cancel it from the current payout wallet now.';
const CONNECT_REASON =
	'Connect the current payout wallet, or use your Snapflow wallet if it is that one.';
</script>

<script lang="ts">
import { MachinePayoutState } from '@snapflow/api-client';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import type { PayoutChangeCancel } from '#lib/features/earnings/state/payout-change-cancel.svelte.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import { pluralize } from '#lib/utils/text.ts';

interface PayoutChangeNoticeProps {
	changes: PayoutChangeCancel;
	manageReason: string | undefined;
}

let { changes, manageReason }: PayoutChangeNoticeProps = $props();

const unapproved = $derived(
	changes.pending.some(
		(machine) => machine.payoutState === MachinePayoutState.UnapprovedChange
	)
);
const title = $derived(
	`${unapproved ? 'Unexpected payout' : 'Payout'} change scheduled on ${pluralize(changes.pending.length, 'machine')}`
);
const cancelReason = $derived(
	manageReason ??
		(changes.cancellable.length === 0 ? CONNECT_REASON : undefined)
);
</script>

{#if changes.pending.length > 0}
	<Notice
		tone={unapproved ? 'error' : 'warning'}
		{title}
		info={unapproved ? UNAPPROVED_INFO : CHANGE_INFO}
	>
		{#snippet action()}
			<span class="flex items-center gap-2">
				{#if changes.cancellable.length === 0 && !changes.connected.connected}
					<ConnectWalletMenu connected={changes.connected} />
				{/if}
				<Chip
					variant={unapproved ? 'primary' : 'secondary'}
					loading={changes.cancelling}
					disabledReason={cancelReason}
					onclick={() => void changes.cancel(changes.cancellable)}
				>
					Cancel {changes.cancellable.length === 1 ? 'change' : 'changes'}
				</Chip>
			</span>
		{/snippet}
	</Notice>
{/if}
