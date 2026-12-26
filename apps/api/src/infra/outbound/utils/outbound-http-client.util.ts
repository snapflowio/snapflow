/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Agent, type Dispatcher, interceptors, request } from 'undici';
import {
	OUTBOUND_DEFAULTS,
	OUTBOUND_GET_METHOD,
	OUTBOUND_HEAD_METHOD,
	OUTBOUND_HOST_HEADER,
	OUTBOUND_LOCATION_HEADER,
	OUTBOUND_MESSAGE,
} from '../constants/outbound.constants';
import { OutboundDestinationError } from '../exceptions/outbound-destination.exception';
import type {
	OutboundHop,
	OutboundPolicy,
	OutboundPolicyInput,
	OutboundReadRetry,
	OutboundRequest,
	OutboundResponse,
} from '../types/outbound.types';
import { readLimitedBody } from './outbound-body.util';
import { guardedConnector } from './outbound-connector.util';
import { resolveAllowedAddresses } from './outbound-lookup.util';
import {
	type GuardedNodeAgents,
	guardedNodeAgents,
} from './outbound-node-agent.util';
import { outboundPolicyOf } from './outbound-policy.util';
import { isRedirectStatus, redirectHop } from './outbound-redirect.util';
import { parseOutboundUrl } from './outbound-url.util';

function assertNoHostHeader(
	headers: Readonly<Record<string, string>> | undefined
): void {
	if (
		headers &&
		Object.keys(headers).some(
			(name) => name.toLowerCase() === OUTBOUND_HOST_HEADER
		)
	) {
		throw new OutboundDestinationError(OUTBOUND_MESSAGE.HOST_OVERRIDE);
	}
}

function retryReads({
	maximumRetries,
	minimumWaitMilliseconds,
	maximumWaitMilliseconds,
}: OutboundReadRetry): Dispatcher.DispatcherComposeInterceptor {
	return interceptors.retry({
		methods: [OUTBOUND_GET_METHOD, OUTBOUND_HEAD_METHOD],
		maxRetries: maximumRetries,
		minTimeout: minimumWaitMilliseconds,
		maxTimeout: maximumWaitMilliseconds,
		throwOnError: false,
		resume: false,
	});
}

export class OutboundHttpClient {
	readonly policy: OutboundPolicy;
	private readonly agent: Agent;
	private readonly dispatcher: Dispatcher;

	constructor(input: OutboundPolicyInput) {
		this.policy = outboundPolicyOf(input);
		this.agent = new Agent({
			connect: guardedConnector(this.policy),
			headersTimeout: this.policy.totalTimeoutMilliseconds,
			bodyTimeout: this.policy.totalTimeoutMilliseconds,
		});
		this.dispatcher = input.readRetry
			? this.agent.compose(retryReads(input.readRetry))
			: this.agent;
	}

	async validate(target: string): Promise<URL> {
		const url = parseOutboundUrl(target, this.policy);
		await resolveAllowedAddresses(url.hostname, this.policy);
		return url;
	}

	nodeAgents(endpoint: string): GuardedNodeAgents {
		parseOutboundUrl(endpoint, this.policy);
		return guardedNodeAgents(this.policy);
	}

	async request(input: OutboundRequest): Promise<OutboundResponse> {
		assertNoHostHeader(input.headers);
		const signal = AbortSignal.timeout(this.policy.totalTimeoutMilliseconds);
		const maxRedirects = input.maxRedirects ?? OUTBOUND_DEFAULTS.maxRedirects;
		let hop: OutboundHop = {
			url: parseOutboundUrl(input.url, this.policy),
			method: input.method,
			headers: input.headers ?? {},
			body: input.body,
		};
		for (let redirects = 0; ; redirects += 1) {
			const response = await request(hop.url, {
				dispatcher: this.dispatcher,
				method: hop.method,
				headers: hop.headers,
				body: hop.body,
				signal,
			});
			if (maxRedirects === 0 || !isRedirectStatus(response.statusCode)) {
				const body = await readLimitedBody(
					response.body,
					input.maxResponseBytes ?? OUTBOUND_DEFAULTS.maxResponseBytes
				);
				return {
					url: hop.url,
					status: response.statusCode,
					headers: response.headers,
					...body,
				};
			}
			await response.body.dump();
			if (redirects >= maxRedirects) {
				throw new OutboundDestinationError(OUTBOUND_MESSAGE.TOO_MANY_REDIRECTS);
			}
			hop = redirectHop(
				hop,
				response.statusCode,
				response.headers[OUTBOUND_LOCATION_HEADER],
				this.policy
			);
		}
	}

	close(): Promise<void> {
		return this.agent.close();
	}
}
