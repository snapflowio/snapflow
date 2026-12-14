/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM } from '@snapflow/schemas/settings/constants/settings.constants';
import {
	cidrListText,
	portRangeListText,
	portText,
	positiveIntegerText,
	proxyHopsText,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

const DEFAULT_RESERVED_PUBLIC_PORTS = '25000-29999';

const reservedPublicPorts = (protocol: string) =>
	environmentVariable(
		portRangeListText().prefault(DEFAULT_RESERVED_PUBLIC_PORTS),
		{
			description: `Comma-separated ${protocol} port ranges, such as ${DEFAULT_RESERVED_PUBLIC_PORTS}, that hold stable public ports reserved platform-wide for exposures; every Edge serving ${protocol} must include them in its port inventory, and the dynamic per-Edge allocation skips them.`,
		}
	);

export const networkEnvironment = defineEnvironment(
	{
		title: 'Network & Proxies',
		description:
			'The HTTP listener, the proxies in front of it and the reserved public exposure ports',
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
		SNAPFLOW_EDGE_TRUSTED_HTTP_PROXY_CIDRS: environmentVariable(
			cidrListText().prefault(''),
			{
				description: `Comma-separated proxy networks (address/prefix) in front of the edges whose forwarded client addresses the edges trust while Cloudflare's published networks are unavailable; at most ${EDGE_TRUSTED_HTTP_PROXY_CIDRS_MAXIMUM}, empty trusts none.`,
			}
		),
		NETWORKING_RESERVED_TCP_PORTS: reservedPublicPorts('TCP'),
		NETWORKING_RESERVED_UDP_PORTS: reservedPublicPorts('UDP'),
	}
);
