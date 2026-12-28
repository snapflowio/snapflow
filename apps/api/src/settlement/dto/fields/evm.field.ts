/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ethereumAddress,
	hexString,
} from '@snapflow/schemas/common/fields/string.field';
import { isAddress } from 'viem';
import {
	EVM_ADDRESS_CHECKSUM_ERROR,
	EVM_ADDRESS_DESCRIPTION,
	EVM_HASH_PATTERN,
} from '../../constants/settlement.constants';

export const evmAddress = ethereumAddress
	.refine((value) => isAddress(value), { error: EVM_ADDRESS_CHECKSUM_ERROR })
	.meta({ description: EVM_ADDRESS_DESCRIPTION });

export const bytes32Hex = hexString(EVM_HASH_PATTERN);
