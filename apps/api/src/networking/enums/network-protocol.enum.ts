/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const NETWORK_PROTOCOL = {
	HTTP: 'http',
	TCP: 'tcp',
	UDP: 'udp',
} as const;
export type NetworkProtocol =
	(typeof NETWORK_PROTOCOL)[keyof typeof NETWORK_PROTOCOL];
export const NETWORK_PROTOCOLS = Object.values(NETWORK_PROTOCOL);

export const networkProtocolSchema = contract(
	'NetworkProtocol',
	z.enum(NETWORK_PROTOCOL)
);
