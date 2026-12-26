/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PreparedWalletCall } from '@snapflow/sdk';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import WalletFeeApprovalView from '#lib/features/wallet/components/wallet-fee-approval-view.svelte';
import type { WalletCallContracts } from './wallet-call.ts';

const APPROVAL_OPTIONS = { size: ModalSize.Sm } as const;

export function approveWalletFee(
	prepared: PreparedWalletCall,
	contracts: WalletCallContracts
): Promise<boolean> {
	return modals
		.interrupt(WalletFeeApprovalView, { prepared, contracts }, APPROVAL_OPTIONS)
		.then((approved) => approved === true);
}
