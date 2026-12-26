/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IPv4, IPv6 } from 'ipaddr.js';

export type OutboundAddress = IPv4 | IPv6;

export type OutboundNetwork = [OutboundAddress, number];

export interface OutboundReadRetry {
	maximumRetries: number;
	minimumWaitMilliseconds: number;
	maximumWaitMilliseconds: number;
}

export interface OutboundPolicyInput {
	allowHttp: boolean;
	allowedCidrs: readonly string[];
	connectTimeoutMilliseconds?: number;
	totalTimeoutMilliseconds?: number;
	readRetry?: OutboundReadRetry;
}

export interface OutboundPolicy {
	allowHttp: boolean;
	allowedNetworks: readonly OutboundNetwork[];
	connectTimeoutMilliseconds: number;
	totalTimeoutMilliseconds: number;
}

export interface OutboundRequest {
	url: string;
	method: string;
	headers?: Readonly<Record<string, string>>;
	body?: string | Buffer;
	maxResponseBytes?: number;
	maxRedirects?: number;
}

export interface OutboundHop {
	url: URL;
	method: string;
	headers: Readonly<Record<string, string>>;
	body?: string | Buffer;
}

export interface OutboundResponse {
	url: URL;
	status: number;
	headers: Readonly<Record<string, string | string[] | undefined>>;
	body: Buffer;
	truncated: boolean;
}
