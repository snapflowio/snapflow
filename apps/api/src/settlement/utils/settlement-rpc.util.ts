/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type HttpTransport, http } from 'viem';
import type { TypedConfigService } from '../../config/services/typed-config.service';
import { SETTLEMENT_RPC_TIMEOUT_MILLISECONDS } from '../constants/settlement.constants';

const BASIC_AUTHORIZATION_SCHEME = 'Basic';

export interface SettlementRpcEndpoint {
	url: string;
	origin: string;
	headers: Record<string, string>;
}

export function settlementRpcEndpoint(
	config: TypedConfigService
): SettlementRpcEndpoint {
	const url = new URL(config.get('settlement.rpcUrl'));
	const credentials =
		url.username || url.password
			? `${decodeURIComponent(url.username)}:${decodeURIComponent(url.password)}`
			: null;
	url.username = '';
	url.password = '';
	return {
		url: url.toString(),
		origin: url.origin,
		headers: credentials
			? {
					authorization: `${BASIC_AUTHORIZATION_SCHEME} ${Buffer.from(credentials).toString('base64')}`,
				}
			: {},
	};
}

export function settlementTransport(config: TypedConfigService): HttpTransport {
	const { url, origin, headers } = settlementRpcEndpoint(config);
	return http(origin, {
		timeout: SETTLEMENT_RPC_TIMEOUT_MILLISECONDS,
		fetchOptions: { headers },
		fetchFn: (_origin, init) => fetch(url, init),
	});
}
