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

export const AbuseSignalKind = {
	MINING_POOL_DNS: 'mining_pool_dns',
	MINING_POOL_CONNECTION: 'mining_pool_connection',
	STRATUM_HANDSHAKE: 'stratum_handshake',
	MINING_PROFILE: 'mining_profile',
	HORIZONTAL_SCAN: 'horizontal_scan',
	VERTICAL_SCAN: 'vertical_scan',
	FAILED_CONNECTIONS: 'failed_connections',
	BRUTE_FORCE: 'brute_force',
	SMTP_ATTEMPTS: 'smtp_attempts',
	CONNECTION_FLOOD: 'connection_flood',
	PACKET_FLOOD: 'packet_flood',
	DNS_FLOOD: 'dns_flood',
	REFLECTION_ATTEMPTS: 'reflection_attempts',
	PROXY_RELAY: 'proxy_relay',
} as const;

export type AbuseSignalKind =
	(typeof AbuseSignalKind)[keyof typeof AbuseSignalKind];

export const abuseSignalKindSchema = contract(
	'AbuseSignalKind',
	z.enum(AbuseSignalKind)
);
