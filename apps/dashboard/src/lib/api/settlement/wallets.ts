/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { client } from '@snapflow/api-client/client.gen';
import {
	getHostEscrowBalanceQueryKey,
	listPaymentWalletsOptions,
	listPaymentWalletsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { PaymentWalletService, type SiweSigner } from '@snapflow/sdk';
import { mutationOptions } from '@tanstack/svelte-query';
import {
	walletFailure,
	walletMutationFn,
} from '#lib/integrations/wallet/wallet-error.ts';

const paymentWallets = new PaymentWalletService(client);

const walletQueryKeys = () => [
	listPaymentWalletsQueryKey(),
	getHostEscrowBalanceQueryKey(),
];

export function paymentWalletsQueryOptions() {
	return listPaymentWalletsOptions();
}

export function linkPaymentWalletMutationOptions() {
	return mutationOptions({
		mutationFn: walletMutationFn((wallet: SiweSigner) =>
			paymentWallets.link(wallet)
		),
		meta: {
			success: 'Payout wallet linked',
			failure: walletFailure('Failed to link the payout wallet'),
			invalidates: walletQueryKeys(),
		},
	});
}

export function unlinkPaymentWalletMutationOptions() {
	return mutationOptions({
		mutationFn: () => paymentWallets.unlink(),
		meta: {
			success: 'Payout wallet unlinked',
			failure: 'Failed to unlink the payout wallet',
			invalidates: walletQueryKeys(),
		},
	});
}
