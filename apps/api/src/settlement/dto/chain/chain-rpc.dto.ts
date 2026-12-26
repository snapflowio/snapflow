/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import {
	CHAIN_RPC_MAXIMUM_PARAMS,
	CHAIN_RPC_READ_METHODS,
	CHAIN_RPC_VERSION,
} from '../../constants/chain-rpc.constants';

export const chainRpcRequestSchema = z.strictObject({
	jsonrpc: z.literal(CHAIN_RPC_VERSION),
	id: z.union([z.number(), z.string()]),
	method: z.enum(CHAIN_RPC_READ_METHODS),
	params: z.array(z.unknown()).max(CHAIN_RPC_MAXIMUM_PARAMS).optional(),
});

export type ChainRpcRequestDto = z.output<typeof chainRpcRequestSchema>;
