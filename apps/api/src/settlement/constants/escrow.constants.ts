/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import type { EscrowEventKind } from '../types/escrow.types';

export const SETTLEMENT_CONTRACTS_ABI = [
	...snapflowEscrowAbi,
	...snapflowDepositRouterAbi,
	...snapflowSupplierPayoutsAbi,
] as const;

export const UNDECODED_CLAIM_FAILURE = 'Undecoded';

export const LARGE_DEPOSIT_THRESHOLD_CENTS = 100_000;

export const ESCROW_TERMS = {
	GOVERNED_REFRESH_MILLISECONDS: MILLISECONDS_PER_MINUTE,
} as const;

export const SETTLEMENT_RECONCILIATION = {
	JOB: 'reconcile-settlement',
	CLAIM_KEY: 'reconcile-settlement',
	CLAIM_SECONDS: SECONDS_PER_DAY / 2,
	ACCOUNTS_PER_MULTICALL: 100,
	REPORTED_DRIFTS: 10,
} as const;

export const ESCROW_CIRCUIT_BREAKER = {
	CLAIM_KEY: 'guard-escrow-solvency',
	INTERVAL_SECONDS: 30,
} as const;

export const SAFE_BLOCK_TAG = 'safe';
export const FINALIZED_BLOCK_TAG = 'finalized';

export const SETTLEMENT_INDEXER = {
	JOB: 'index-settlement-events',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
	ALERT_AFTER_FAILED_RUNS: 5,
	LAG_ALERT_BLOCKS: 1_800n,
	BACKOFF: {
		baseMilliseconds: 5 * MILLISECONDS_PER_SECOND,
		capMilliseconds: 5 * MILLISECONDS_PER_MINUTE,
	},
} as const;

export const ESCROW_EVENT_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

export const ESCROW_PENDING = {
	CACHE_MILLISECONDS: 4 * MILLISECONDS_PER_SECOND,
	CACHE_KEY_SEPARATOR: ':',
} as const;

export const ESCROW_LOG_RANGE = {
	successesBeforeGrowth: 20,
	growthFactor: 2n,
	providerLimitMilliseconds: MILLISECONDS_PER_HOUR,
} as const;

export const MAXIMUM_DATE_MILLISECONDS = 8_640_000_000_000_000;

export const DEPOSITED_EVENT: EscrowEventKind = 'Deposited';

export const WITHDRAWN_EVENT: EscrowEventKind = 'Withdrawn';

export const ROUTED_DEPOSIT_EVENT: EscrowEventKind = 'RoutedDeposit';

export const AUTO_TOP_UP_SET_EVENT: EscrowEventKind = 'AutoTopUpSet';

export const PAYER_EVENT_KINDS: readonly EscrowEventKind[] = [
	DEPOSITED_EVENT,
	ROUTED_DEPOSIT_EVENT,
	AUTO_TOP_UP_SET_EVENT,
];

export const ROLE_GRANTED_EVENT: EscrowEventKind = 'RoleGranted';

export const WITHDRAWAL_REQUESTED_EVENT: EscrowEventKind =
	'WithdrawalRequested';

export const ZERO_MICRO_USD = '0';

export const EMPTY_ESCROW_ACCOUNT = {
	freeMicroUsd: ZERO_MICRO_USD,
	pendingMicroUsd: ZERO_MICRO_USD,
	withdrawalUnlockAt: null,
	suspensionEndsAt: null,
	suspensionReason: null,
	depositDeniedAt: null,
} as const;

export const EMPTY_SUPPLIER_ACCOUNT = {
	lockedMicroUsd: ZERO_MICRO_USD,
	availableMicroUsd: ZERO_MICRO_USD,
	nextUnlockAt: null,
	postedTotalMicroUsd: ZERO_MICRO_USD,
	withdrawnTotalMicroUsd: ZERO_MICRO_USD,
	payoutAddress: null,
	pendingPayoutAddress: null,
	pendingEffectiveAt: null,
} as const;

export const EMPTY_ESCROW_CONTRACT_STATE = {
	claimsFrozenSince: null,
	claimsFrozenUntil: null,
	claimsFrozenSeconds: 0,
} as const;
