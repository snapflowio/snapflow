/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	compatibilityFallbackHandlerAddress,
	safeL2Address,
} from '@snapflow/contracts/safe';
import type { OrganizationPermissions } from '@snapflow/organization-access';

export const TEAM_WALLET_SALT_LABEL = 'snapflow.team-wallet';

export const MEMBER_WALLET_REVOCATION_JOB = 'revoke-former-member-wallets';

export const TEAM_SAFE_FALLBACK_HANDLER = compatibilityFallbackHandlerAddress;

export const TEAM_SAFE_SINGLETON = safeL2Address;

export const TEAM_WALLET_CUSTODY_CHECK = {
	JOB: 'check-team-wallet-custody',
	BATCH_SIZE: 50,
} as const;

export const CUSTODY_CHECK_FAILURE = {
	SNAPFLOW_OWNER: 'an address Snapflow controls is an owner of the Safe',
	UNREGISTERED_OWNER:
		'an owner of the Safe is not a registered passkey or recovery owner of the team',
	MODULE_ENABLED: 'the Safe has a module enabled',
	GUARD_SET: 'the Safe has a transaction guard set',
	FALLBACK_HANDLER_CHANGED:
		'the Safe fallback handler is not the pinned compatibility fallback handler',
	SINGLETON_CHANGED:
		'the Safe proxy does not point at the pinned Safe singleton',
	THRESHOLD_INVALID: 'the Safe threshold is outside 1 to the number of owners',
} as const;

export type CustodyCheckFailure =
	(typeof CUSTODY_CHECK_FAILURE)[keyof typeof CUSTODY_CHECK_FAILURE];

export const TEAM_WALLET_OWNER_PERMISSION: OrganizationPermissions = {
	member: ['update'],
	billing: ['manage'],
};

export const SPONSORED_WALLET_FEE_MICRO_USD = '0';

export const SPONSORED_UPKEEP = {
	WINDOW_DAYS: 30,
	TRANSACTIONS_PER_WINDOW: 5,
	WALLET_BELOW_CENTS: 100,
} as const;

export const WALLET_TRANSACTION_LIMITS = {
	DATA_MAX_LENGTH: 16_384,
	SIGNATURE_MAX_LENGTH: 4_096,
	MULTI_SEND_MAX_CALLS: 10,
	FEE_MAX_DIGITS: 20,
	LIST_MAX: 50,
	OPEN_MAX: 10,
} as const;

export const WALLET_GAS = {
	TRANSACTION: 21_000n,
	CALLDATA_ZERO_BYTE: 4n,
	CALLDATA_NONZERO_BYTE: 16n,
	SAFE_EXECUTION: 70_000n,
	SIGNATURE_BYTES: 512,
} as const;

export const WALLET_RELAYER = {
	BATCH_SIZE: 20,
	MAXIMUM_ATTEMPTS: 10,
	GAS_LIMIT_MARGIN_BASIS_POINTS: 2_500n,
} as const;

export const HEX_DATA_PATTERN = /^0x([0-9a-fA-F]{2})*$/;

export const TeamWalletErrorCode = {
	WALLET_NOT_FOUND: 'team_wallet_not_found',
	OWNER_NOT_FOUND: 'team_wallet_owner_not_found',
	OWNER_CHANGE_INVALID: 'team_wallet_owner_change_invalid',
	PASSKEY_NOT_FOUND: 'wallet_passkey_not_found',
	PASSKEY_NOT_WALLET_CAPABLE: 'wallet_passkey_not_p256',
	SIGNER_NOT_OWNER: 'wallet_signer_not_owner',
	CALL_NOT_ALLOWED: 'wallet_call_not_allowed',
	COUNTERPARTY_SANCTIONED: 'wallet_counterparty_sanctioned',
	SANCTIONS_CASE_OPEN: 'wallet_sanctions_case_open',
	RECOVERY_OWNER_REQUIRED: 'wallet_recovery_owner_required',
	RECOVERY_OWNER_INVALID: 'wallet_recovery_owner_invalid',
	RECOVERY_OWNER_EXISTS: 'wallet_recovery_owner_exists',
	NONCE_MISMATCH: 'wallet_nonce_mismatch',
	SIGNATURE_INVALID: 'wallet_signature_invalid',
	SIMULATION_FAILED: 'wallet_transaction_simulation_failed',
	QUEUE_FULL: 'wallet_relay_queue_full',
	INSUFFICIENT_FUNDS: 'wallet_insufficient_usdc_for_gas',
	FEE_TOO_LOW: 'wallet_fee_too_low',
	FEE_ABOVE_CAP: 'wallet_fee_above_cap',
	FEE_INVALID: 'wallet_fee_invalid',
	TRANSACTION_NOT_FOUND: 'wallet_transaction_not_found',
	CUSTODY_CHECK_FAILED: 'wallet_custody_check_failed',
} as const;

export type TeamWalletErrorCode =
	(typeof TeamWalletErrorCode)[keyof typeof TeamWalletErrorCode];
