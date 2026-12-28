/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

export const SIWE_NONCE_TTL_MILLISECONDS = 10 * MILLISECONDS_PER_MINUTE;
export const SIWE_NONCE_KEY_PREFIX = 'settlement:siwe-nonce';
export const SIWE_MESSAGE_VERSION = '1';

export const SIWE_LINK_STATEMENT =
	'Link this wallet to receive Snapflow host earnings from the USDC escrow.';

export const SIWE_RECOVERY_OWNER_STATEMENT =
	"Add this wallet as the recovery owner of my team's Snapflow wallet.";

export const SIWE_NONCE_SCOPE = {
	PAYMENT_WALLET: 'payment-wallet',
	RECOVERY_OWNER: 'recovery-owner',
} as const;

export const PAYMENT_WALLET_LIMITS = {
	MESSAGE_MAX_LENGTH: 2_048,
	SIGNATURE_MAX_LENGTH: 16_384,
} as const;

export const SIGNATURE_PATTERN = /^0x[0-9a-fA-F]+$/;

export const PaymentWalletErrorCode = {
	MESSAGE_INVALID: 'wallet_message_invalid',
	NONCE_NOT_FOUND: 'wallet_nonce_not_found',
	SIGNATURE_INVALID: 'wallet_signature_invalid',
	ADDRESS_SANCTIONED: 'wallet_address_sanctioned',
	ADDRESS_IN_USE: 'wallet_address_in_use',
	PAYOUT_WALLET_PINNED: 'payout_wallet_pinned',
	SANCTIONS_SCREENING_UNAVAILABLE: 'sanctions_screening_unavailable',
} as const;

export type PaymentWalletErrorCode =
	(typeof PaymentWalletErrorCode)[keyof typeof PaymentWalletErrorCode];
