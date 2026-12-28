/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Injectable,
	Logger,
	ServiceUnavailableException,
} from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	SETTLEMENT_CHAIN_UNAVAILABLE_RESPONSE,
	SETTLEMENT_RPC_TIMEOUT_MILLISECONDS,
} from '../../constants/settlement.constants';
import type { ChainRpcRequestDto } from '../../dto/chain/chain-rpc.dto';
import {
	type SettlementRpcEndpoint,
	settlementRpcEndpoints,
} from '../../utils/settlement-rpc.util';

const JSON_CONTENT_TYPE = 'application/json';

@Injectable()
export class ChainRpcProxyService {
	private readonly logger = new Logger(ChainRpcProxyService.name);

	private readonly endpoints: readonly SettlementRpcEndpoint[];

	constructor(config: TypedConfigService) {
		this.endpoints = settlementRpcEndpoints(config);
	}

	async forward(request: ChainRpcRequestDto): Promise<unknown> {
		const failures: unknown[] = [];
		for (const endpoint of this.endpoints) {
			try {
				return await this.ask(endpoint, request);
			} catch (error) {
				failures.push(error);
				this.logger.warn(
					`${endpoint.origin} could not answer ${request.method}: ${errorMessage(error)}`
				);
			}
		}
		throw new ServiceUnavailableException(
			SETTLEMENT_CHAIN_UNAVAILABLE_RESPONSE,
			{ cause: new AggregateError(failures) }
		);
	}

	private async ask(
		{ url, headers }: SettlementRpcEndpoint,
		{ jsonrpc, id, method, params }: ChainRpcRequestDto
	): Promise<unknown> {
		const response = await fetch(url, {
			method: 'POST',
			headers: { ...headers, 'content-type': JSON_CONTENT_TYPE },
			body: JSON.stringify({ jsonrpc, id, method, params: params ?? [] }),
			signal: AbortSignal.timeout(SETTLEMENT_RPC_TIMEOUT_MILLISECONDS),
		});
		if (!response.ok) {
			await response.body?.cancel();
			throw new Error(`The settlement RPC answered HTTP ${response.status}`);
		}
		return response.json();
	}
}
