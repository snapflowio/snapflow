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
import {
	EVM_ADDRESS_API_PROPERTY,
	EVM_HASH_PATTERN,
} from '../../constants/settlement.constants';

export const evmAddress = ethereumAddress.meta({
	description: EVM_ADDRESS_API_PROPERTY.description,
});

export const bytes32Hex = hexString(EVM_HASH_PATTERN);
