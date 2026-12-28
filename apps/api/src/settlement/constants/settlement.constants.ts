/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import type { Chain, PrepareTransactionRequestParameterType } from 'viem';
import { base, baseSepolia, foundry } from 'viem/chains';
import {
	SETTLEMENT_CHAIN_ID,
	type SettlementChainId,
} from '../../config/constants/settlement-chain.constants';
import type { PermissionPair } from '../../organization/utils/organization-permissions.util';
import { SettlementParty } from '../enums/settlement-party.enum';
import { SettlementErrorCode } from './payment-channel.constants';

export const SETTLEMENT_PUBLIC_CLIENT = Symbol('SETTLEMENT_PUBLIC_CLIENT');
export const SETTLEMENT_RELAYER_WALLET = Symbol('SETTLEMENT_RELAYER_WALLET');
export const SETTLEMENT_POSTER_WALLET = Symbol('SETTLEMENT_POSTER_WALLET');

export const RELAY_FEE_POLICY = {
	MARGIN_BASIS_POINTS: 2_000,
	WALLET_FEE_CAP_BASIS_POINTS: 15_000,
} as const;

export const SETTLEMENT_CHAINS: Readonly<Record<SettlementChainId, Chain>> = {
	[SETTLEMENT_CHAIN_ID.BASE]: base,
	[SETTLEMENT_CHAIN_ID.BASE_SEPOLIA]: baseSepolia,
	[SETTLEMENT_CHAIN_ID.LOCAL]: foundry,
};

export const SETTLEMENT_RPC_TIMEOUT_MILLISECONDS = 10 * MILLISECONDS_PER_SECOND;

export const SETTLEMENT_CHAIN_RETRY_AFTER_SECONDS =
	SETTLEMENT_RPC_TIMEOUT_MILLISECONDS / MILLISECONDS_PER_SECOND;

export const SETTLEMENT_CHAIN_UNAVAILABLE_RESPONSE = {
	code: SettlementErrorCode.CHAIN_UNAVAILABLE,
	message: 'The settlement chain is unreachable; retry shortly',
} as const;

export const CHAIN_IDENTITY_RETRY_BACKOFF = {
	baseMilliseconds: MILLISECONDS_PER_SECOND,
	capMilliseconds: SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND,
} as const;

export const RELAYER_FEE_BUMP = {
	REPLACE_AFTER_SECONDS: 2 * SECONDS_PER_MINUTE,
	NUMERATOR: 1_125n,
	DENOMINATOR: 1_000n,
	MINIMUM_INCREMENT: 1n,
	MAXIMUM_MULTIPLIER: 4n,
} as const;

export const RELAYER_PREPARED_PARAMETERS: PrepareTransactionRequestParameterType[] =
	['chainId', 'fees', 'gas', 'type'];

export const RELAYER_SIMULATION_BLOCK_TAG = 'pending';

export const RELAYER_REVERT_LIMIT = {
	MAXIMUM_REVERTS: 3,
	WINDOW_SECONDS: SECONDS_PER_DAY,
} as const;

export const CHAIN_CLOCK_REFRESH_MILLISECONDS = {
	OFFSET: MILLISECONDS_PER_MINUTE,
	REACHED: 5 * MILLISECONDS_PER_SECOND,
} as const;

export const CHAIN_PACE = {
	ACTIVE_KEY: 'settlement-chain-active',
	ACTIVE_SECONDS: 2 * SECONDS_PER_MINUTE,
	IDLE_KEY_PREFIX: 'settlement-chain-idle:',
	IDLE_INTERVAL_SECONDS: 30,
} as const;

export const CHAIN_BLOCK_TIME = {
	SAMPLE_BLOCKS: 100n,
	REFRESH_MILLISECONDS: 10 * MILLISECONDS_PER_MINUTE,
} as const;

export const EVM_ADDRESS_LENGTH = 42;
export const EVM_HASH_LENGTH = 66;
export const EVM_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;

export const EVM_ADDRESS_DESCRIPTION = 'EIP-55 checksummed address';

export const EVM_ADDRESS_CHECKSUM_ERROR =
	'The address has mixed case but an invalid EIP-55 checksum';

export const SETTLEMENT_PARTY_READ_PERMISSION: Readonly<
	Record<SettlementParty, PermissionPair>
> = {
	[SettlementParty.CUSTOMER]: { resource: 'billing', action: 'read' },
	[SettlementParty.HOST]: { resource: 'payouts', action: 'read' },
};

export const SETTLEMENT_PARTIES = Object.values(SettlementParty);

export const SETTLEMENT_OPERATOR = {
	JOB: 'operate-settlement',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
	BATCH_SIZE: 50,
} as const;
