/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type WalletTransaction,
	WalletTransactionStatus,
} from '@snapflow/api-client';
import type { ToastInput } from '#lib/components/ui/toast/toast-model.ts';
import {
	type SettlementChainId,
	settlementChain,
} from '#lib/integrations/wallet/wallet-networks.ts';
import {
	explorerName,
	explorerTransactionUrl,
	openExplorer,
} from './explorer.ts';

const PERSISTENT = 0;
const KEEP_WORKING = 'You can keep working; Snapflow shows the result here.';

export const SIGNING_TOAST: ToastInput = {
	message: 'Signing with your passkey',
	description: 'Confirm the passkey prompt to send the transaction.',
	variant: 'loading',
	duration: PERSISTENT,
};

function explorerAction(
	chainId: SettlementChainId,
	hash: string | null
): ToastInput['action'] {
	const href = hash ? explorerTransactionUrl(chainId, hash) : null;
	return href
		? {
				label: `View on ${explorerName(chainId)}`,
				onClick: () => openExplorer(href),
			}
		: undefined;
}

export function relayToast(
	chainId: SettlementChainId,
	transaction: Pick<WalletTransaction, 'status' | 'transactionHash'>
): ToastInput {
	const network = settlementChain(chainId).name;
	return {
		message:
			transaction.status === WalletTransactionStatus.Queued
				? `Submitted, sending to ${network}`
				: `Confirming on ${network}`,
		description: KEEP_WORKING,
		variant: 'loading',
		duration: PERSISTENT,
		action: explorerAction(chainId, transaction.transactionHash),
	};
}
