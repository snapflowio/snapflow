/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OUTBOUND_DEFAULTS } from '../constants/outbound.constants';
import type {
	OutboundPolicy,
	OutboundPolicyInput,
} from '../types/outbound.types';
import { outboundNetworkOf } from './outbound-address.util';

export function outboundPolicyOf(input: OutboundPolicyInput): OutboundPolicy {
	const totalTimeoutMilliseconds =
		input.totalTimeoutMilliseconds ??
		OUTBOUND_DEFAULTS.totalTimeoutMilliseconds;
	return {
		allowHttp: input.allowHttp,
		allowedNetworks: input.allowedCidrs.map(outboundNetworkOf),
		totalTimeoutMilliseconds,
		connectTimeoutMilliseconds: Math.min(
			input.connectTimeoutMilliseconds ??
				OUTBOUND_DEFAULTS.connectTimeoutMilliseconds,
			totalTimeoutMilliseconds
		),
	};
}
