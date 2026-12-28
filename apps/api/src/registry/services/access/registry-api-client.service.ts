/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	HttpStatus,
	Injectable,
	type OnApplicationShutdown,
} from '@nestjs/common';
import {
	basicAuthorization,
	bearerAuthorization,
	bearerToken,
	bearerTokenUrl,
	type RegistryBasicCredentials,
} from '../../../common/utils/oci-registry-auth.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { OUTBOUND_GET_METHOD } from '../../../infra/outbound/constants/outbound.constants';
import type {
	OutboundRequest,
	OutboundResponse,
} from '../../../infra/outbound/types/outbound.types';
import { OutboundHttpClient } from '../../../infra/outbound/utils/outbound-http-client.util';
import { REGISTRY_REQUEST } from '../../constants/registry-request.constants';

export type RegistryRequest = Pick<
	OutboundRequest,
	'url' | 'method' | 'headers' | 'maxResponseBytes'
>;

const EVERY_NETWORK = ['0.0.0.0/0', '::/0'] as const;

@Injectable()
export class RegistryApiClient implements OnApplicationShutdown {
	private readonly client: OutboundHttpClient;
	private readonly platformClient = new OutboundHttpClient({
		allowHttp: true,
		allowedCidrs: EVERY_NETWORK,
		totalTimeoutMilliseconds: REGISTRY_REQUEST.TIMEOUT_MILLISECONDS,
	});

	constructor(config: TypedConfigService) {
		const outbound = config.get('webhooks');
		this.client = new OutboundHttpClient({
			allowHttp: outbound.allowHttp,
			allowedCidrs: outbound.allowedCidrs,
			totalTimeoutMilliseconds: REGISTRY_REQUEST.TIMEOUT_MILLISECONDS,
		});
	}

	requestPlatform(
		input: RegistryRequest,
		credentials: RegistryBasicCredentials
	): Promise<OutboundResponse> {
		return this.send(
			input,
			basicAuthorization(credentials),
			this.platformClient
		);
	}

	async request(
		input: RegistryRequest,
		credentials: RegistryBasicCredentials | null
	): Promise<OutboundResponse> {
		const challenge = await this.send(input, null);
		if (challenge.status !== HttpStatus.UNAUTHORIZED) return challenge;
		const basic = credentials && basicAuthorization(credentials);
		const tokenUrl = bearerTokenUrl(challenge, credentials?.username);
		if (!tokenUrl) return basic ? this.send(input, basic) : challenge;
		const issued = await this.send(
			{ url: tokenUrl.toString(), method: OUTBOUND_GET_METHOD },
			basic
		);
		const token = bearerToken(issued);
		if (token) return this.send(input, bearerAuthorization(token));
		return issued.status === HttpStatus.OK ? challenge : issued;
	}

	async onApplicationShutdown(): Promise<void> {
		await Promise.all([this.client.close(), this.platformClient.close()]);
	}

	private send(
		{
			url,
			method,
			headers,
			maxResponseBytes = REGISTRY_REQUEST.MAX_RESPONSE_BYTES,
		}: RegistryRequest,
		authorization: string | null,
		client = this.client
	): Promise<OutboundResponse> {
		return client.request({
			url,
			method,
			headers: { ...headers, ...(authorization ? { authorization } : {}) },
			maxResponseBytes,
		});
	}
}
