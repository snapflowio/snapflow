/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { buildConnector } from 'undici';
import { OUTBOUND_MESSAGE } from '../constants/outbound.constants';
import { OutboundDestinationError } from '../exceptions/outbound-destination.exception';
import type { OutboundPolicy } from '../types/outbound.types';
import { guardedLookup } from './outbound-lookup.util';
import { isRejectedLiteral } from './outbound-url.util';

export function guardedConnector(
	policy: OutboundPolicy
): buildConnector.connector {
	const connect = buildConnector({
		lookup: guardedLookup(policy),
		timeout: policy.connectTimeoutMilliseconds,
	});
	return (options, callback) => {
		if (isRejectedLiteral(options.hostname, policy)) {
			callback(
				new OutboundDestinationError(OUTBOUND_MESSAGE.PRIVATE_LITERAL),
				null
			);
			return;
		}
		connect(options, callback);
	};
}
