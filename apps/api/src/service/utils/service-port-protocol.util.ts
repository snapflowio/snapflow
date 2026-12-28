/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServicePortProtocol } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import { NETWORK_PROTOCOL } from '../../networking/enums/network-protocol.enum';
import type { PublicPortProtocol } from '../../networking/types/networking.types';
import { PodPortProtocol } from '../../workload/enums/pod-port-protocol.enum';

const PUBLIC_PORT_PROTOCOL = {
	[ServicePortProtocol.TCP]: NETWORK_PROTOCOL.TCP,
	[ServicePortProtocol.UDP]: NETWORK_PROTOCOL.UDP,
} as const satisfies Record<ServicePortProtocol, PublicPortProtocol>;

const CONTAINER_PORT_PROTOCOL = {
	[ServicePortProtocol.TCP]: PodPortProtocol.TCP,
	[ServicePortProtocol.UDP]: PodPortProtocol.UDP,
} as const satisfies Record<ServicePortProtocol, PodPortProtocol>;

export function containerPortProtocol(
	protocol: ServicePortProtocol
): PodPortProtocol {
	return CONTAINER_PORT_PROTOCOL[protocol];
}

export function publicPortProtocol(
	protocol: ServicePortProtocol
): PublicPortProtocol {
	return PUBLIC_PORT_PROTOCOL[protocol];
}
