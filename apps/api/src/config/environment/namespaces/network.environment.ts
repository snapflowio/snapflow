/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	portText,
	positiveIntegerText,
	proxyHopsText,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const networkEnvironment = defineEnvironment(
	{
		title: 'Network & Proxies',
		description: 'The HTTP listener and the proxies in front of it',
	},
	{
		PORT: environmentVariable(portText().prefault('3001'), {
			description: 'TCP port the HTTP API listens on.',
		}),
		SNAPFLOW_TRUSTED_PROXY_HOPS: environmentVariable(
			proxyHopsText().prefault(''),
			{
				description:
					'The exact proxy chain in front of the API, nearest hop first: hops separated by ";", each a comma-separated list of IP addresses or CIDR ranges. Hop N is trusted only when it matches the Nth entry, and the client IP is the first X-Forwarded-For address past the chain. Empty trusts no proxy and uses the socket address.',
			}
		),
		HTTP_KEEP_ALIVE_TIMEOUT_MS: environmentVariable(
			positiveIntegerText().prefault('95000'),
			{
				description:
					'Milliseconds an idle keep-alive connection stays open; keep it above the idle timeout of the proxy in front of the API (Traefik: 90 s).',
			}
		),
		HTTP_HEADERS_TIMEOUT_MS: environmentVariable(
			positiveIntegerText().prefault('96000'),
			{
				description:
					'Milliseconds a client has to send the request headers; must be above HTTP_KEEP_ALIVE_TIMEOUT_MS.',
			}
		),
	}
);
