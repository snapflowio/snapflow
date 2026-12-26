<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MANAGE_REQUIRED = 'Needs billing: manage';
</script>

<script lang="ts">
import type { EscrowAccount } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import type { PendingEscrowRow } from '#lib/features/billing/lib/escrow/pending-escrow.ts';
import { EscrowWithdrawal } from '#lib/features/billing/state/escrow-withdrawal.svelte.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import CompleteWithdrawalModal from '../funding/complete-withdrawal-modal.svelte';
import PendingEscrowTable from './pending-escrow-table.svelte';

interface PendingEscrowListProps {
	account: EscrowAccount;
	rows: readonly PendingEscrowRow[];
	delayed: boolean;
	source: FundingSource;
	wallet: TeamWalletState;
	canManage: boolean;
}

let {
	account,
	rows,
	delayed,
	source,
	wallet,
	canManage,
}: PendingEscrowListProps = $props();

const withdrawal = new EscrowWithdrawal(
	() => account,
	() => source
);

const actionReason = $derived.by(() => {
	if (!canManage) return MANAGE_REQUIRED;
	return source.canSign ? null : source.hint;
});
const pendingAmount = $derived(formatUsd(account.pendingMicroUsd));

function cancelWithdrawal(): void {
	void confirm({
		title: 'Cancel the withdrawal',
		text: `${pendingAmount} goes back to your available balance.`,
		confirmLabel: 'Cancel withdrawal',
		cancelLabel: 'Keep it',
		action: () => withdrawal.cancel.mutateAsync({ funder: source.funder }),
	});
}

function completeWithdrawal(): void {
	if (!canManage) return;
	void modals.open(CompleteWithdrawalModal, {
		wallet,
		amountMicroUsd: account.pendingMicroUsd,
	});
}
</script>

{#if rows.length > 0}
	<SectionCard title="Pending">
		<PendingEscrowTable
			{rows}
			{delayed}
			{actionReason}
			onCancel={cancelWithdrawal}
			onComplete={completeWithdrawal}
		/>
	</SectionCard>
{/if}
