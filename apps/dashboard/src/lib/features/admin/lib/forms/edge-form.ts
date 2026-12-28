/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type CreateEdge, NetworkProtocol } from '@snapflow/api-client';
import { VALID_HOSTNAME_PATTERN } from '@snapflow/schemas/domain/constants/domain.constants';
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import {
	parsePort,
	parsePortRanges,
} from '@snapflow/schemas/networking/utils/port-range.util';
import * as z from 'zod';

const DEFAULT_TUNNEL_PORT = '8443';

export const EDGE_PROTOCOL_OPTIONS = Object.values(NetworkProtocol).map(
	(protocol) => ({ label: protocol.toUpperCase(), value: protocol })
);

function parseIssue(parse: (value: string) => unknown) {
	return (value: string, context: z.RefinementCtx<string>): void => {
		try {
			parse(value);
		} catch (error) {
			if (!(error instanceof Error)) throw error;
			context.addIssue({ code: 'custom', message: error.message });
		}
	};
}

const portRangesSchema = z
	.string()
	.trim()
	.superRefine(parseIssue(parsePortRanges));

export const createEdgeSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Name is required')
		.max(
			NETWORKING_INPUT_LIMITS.maximumNameLength,
			`Use at most ${NETWORKING_INPUT_LIMITS.maximumNameLength} characters`
		),
	publicHost: z
		.string()
		.trim()
		.toLowerCase()
		.min(1, { error: 'Public host is required', abort: true })
		.regex(
			VALID_HOSTNAME_PATTERN,
			'Enter a hostname, such as edge-us-east.example.com'
		),
	publicAddress: z
		.string()
		.trim()
		.pipe(
			z.union([z.ipv4(), z.ipv6()], {
				error: 'Enter the IP address the public host resolves to',
			})
		),
	tunnelPort: z.string().trim().superRefine(parseIssue(parsePort)),
	protocols: z
		.array(z.enum(NetworkProtocol))
		.min(1, 'Choose at least one protocol'),
	tcpPorts: portRangesSchema,
	udpPorts: portRangesSchema,
});

export type CreateEdgeValues = z.input<typeof createEdgeSchema>;

export const CREATE_EDGE_DEFAULT_VALUES: CreateEdgeValues = {
	name: '',
	publicHost: '',
	publicAddress: '',
	tunnelPort: DEFAULT_TUNNEL_PORT,
	protocols: [NetworkProtocol.Http],
	tcpPorts: '',
	udpPorts: '',
};

export function createEdgeBody(values: CreateEdgeValues): CreateEdge {
	const parsed = createEdgeSchema.parse(values);
	return {
		name: parsed.name,
		publicHost: parsed.publicHost,
		tunnelAddress: {
			host: parsed.publicHost,
			port: Number(parsed.tunnelPort),
		},
		publicAddresses: [
			{
				host: parsed.publicHost,
				address: parsed.publicAddress,
				protocols: parsed.protocols,
			},
		],
		portInventory: {
			tcp: parsePortRanges(parsed.tcpPorts),
			udp: parsePortRanges(parsed.udpPorts),
		},
		supportedProtocols: parsed.protocols,
	};
}
