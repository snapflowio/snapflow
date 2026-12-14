/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SanctionedWalletRole = {
	PAYOUT_WALLET: 'payout_wallet',
	DEPOSIT_PAYER: 'deposit_payer',
	AUTO_TOP_UP_PAYER: 'auto_top_up_payer',
} as const;

export type SanctionedWalletRole =
	(typeof SanctionedWalletRole)[keyof typeof SanctionedWalletRole];

export const SANCTIONED_WALLET_ROLE_LABEL = {
	[SanctionedWalletRole.PAYOUT_WALLET]: 'payout wallet',
	[SanctionedWalletRole.DEPOSIT_PAYER]: 'deposit payer',
	[SanctionedWalletRole.AUTO_TOP_UP_PAYER]: 'auto top-up payer',
} as const satisfies Record<SanctionedWalletRole, string>;
