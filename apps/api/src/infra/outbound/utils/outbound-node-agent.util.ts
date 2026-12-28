/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import http from 'node:http';
import https from 'node:https';
import type { OutboundPolicy } from '../types/outbound.types';
import { guardedLookup } from './outbound-lookup.util';

export interface GuardedNodeAgents {
	httpAgent: http.Agent;
	httpsAgent: https.Agent;
}

export function guardedNodeAgents(policy: OutboundPolicy): GuardedNodeAgents {
	const options = { keepAlive: true, lookup: guardedLookup(policy) };
	return {
		httpAgent: new http.Agent(options),
		httpsAgent: new https.Agent(options),
	};
}
