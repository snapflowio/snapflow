/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	formatPortRanges,
	type PortRange,
	uncoveredPortRanges,
} from '@snapflow/schemas/networking/utils/port-range.util';
import {
	type ApiErrorBody,
	apiError,
} from '../../../common/utils/error/api-error.util';
import type { Edge } from '../../entities/edge.entity';
import { NETWORK_PROTOCOL } from '../../enums/network-protocol.enum';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import type { PublicPortProtocol } from '../../types/networking.types';

export const PUBLIC_PORT_PROTOCOLS = [
	NETWORK_PROTOCOL.TCP,
	NETWORK_PROTOCOL.UDP,
] as const satisfies readonly PublicPortProtocol[];

export type ReservedPortRanges = Readonly<
	Record<PublicPortProtocol, readonly PortRange[]>
>;

type MissingReservedPorts = Readonly<{
	protocol: PublicPortProtocol;
	ranges: PortRange[];
}>;

export function missingReservedPorts(
	edge: Pick<Edge, 'portInventory' | 'supportedProtocols'>,
	reserved: ReservedPortRanges
): MissingReservedPorts[] {
	return PUBLIC_PORT_PROTOCOLS.filter((protocol) =>
		edge.supportedProtocols.includes(protocol)
	)
		.map((protocol) => ({
			protocol,
			ranges: uncoveredPortRanges(
				edge.portInventory[protocol],
				reserved[protocol]
			),
		}))
		.filter(({ ranges }) => ranges.length > 0);
}

export function servesReservedPorts(
	edge: Pick<Edge, 'portInventory' | 'supportedProtocols'>,
	reserved: ReservedPortRanges
): boolean {
	return missingReservedPorts(edge, reserved).length === 0;
}

export function edgePortInventoryIncomplete(
	missing: readonly MissingReservedPorts[]
): ApiErrorBody {
	const ports = missing
		.map(
			({ protocol, ranges }) =>
				`${protocol.toUpperCase()} ${formatPortRanges(ranges)}`
		)
		.join('; ');
	return apiError(
		NetworkingErrorCode.EDGE_PORT_INVENTORY_INCOMPLETE,
		`The Edge port inventory leaves out the reserved public ports ${ports}. Add them to the TCP and UDP port ranges of the Edge.`
	);
}
