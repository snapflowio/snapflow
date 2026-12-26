/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PaymentWallet } from '@snapflow/api-client';
import type { ComponentProps } from 'svelte';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ChangePayoutWalletModal from '#lib/features/earnings/components/change-payout-wallet-modal.svelte';
import ExportStatementModal from '#lib/features/earnings/components/export-statement-modal.svelte';
import WithdrawEarningsModal from '#lib/features/earnings/components/withdraw-earnings-modal.svelte';

const SMALL_MODAL = { size: ModalSize.Sm } as const;

export function openPayoutWalletChange(
	current: () => PaymentWallet | undefined,
	onUnlink?: () => Promise<boolean>
): void {
	void modals.open(ChangePayoutWalletModal, { current, onUnlink });
}

export function openStatementExport(
	machineName: (machineId: string | null) => string
): void {
	void modals.open(ExportStatementModal, { machineName }, SMALL_MODAL);
}

export function openEarningsWithdrawal(
	props: ComponentProps<typeof WithdrawEarningsModal>
): void {
	void modals.open(WithdrawEarningsModal, props);
}
