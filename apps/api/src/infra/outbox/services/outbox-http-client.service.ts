/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { OutboundHttpClient } from '../../outbound/utils/outbound-http-client.util';
import { OUTBOX_HTTP } from '../constants/outbox-http.constants';

export interface OutboxHttpResponse {
	succeeded: boolean;
	status: number;
	body: string;
}

@Injectable()
export class OutboxHttpClientService implements OnApplicationShutdown {
	private readonly client: OutboundHttpClient;

	constructor(config: TypedConfigService) {
		const webhooks = config.get('webhooks');
		this.client = new OutboundHttpClient({
			allowHttp: webhooks.allowHttp,
			allowedCidrs: webhooks.allowedCidrs,
			totalTimeoutMilliseconds: webhooks.timeoutMilliseconds,
		});
	}

	get leaseSeconds(): number {
		return Math.ceil(
			this.client.policy.totalTimeoutMilliseconds / MILLISECONDS_PER_SECOND
		);
	}

	validateDestination(target: string): Promise<URL> {
		return this.client.validate(target);
	}

	async post(
		url: string,
		headers: Readonly<Record<string, string>>,
		body: string
	): Promise<OutboxHttpResponse> {
		const response = await this.client.request({
			url,
			method: OUTBOX_HTTP.METHOD,
			headers,
			body,
			maxResponseBytes: OUTBOX_HTTP.RESPONSE_BODY_MAX_BYTES,
			maxRedirects: OUTBOX_HTTP.MAX_REDIRECTS,
		});
		return {
			succeeded:
				response.status >= OUTBOX_HTTP.SUCCESS_MINIMUM &&
				response.status <= OUTBOX_HTTP.SUCCESS_MAXIMUM,
			status: response.status,
			body: response.body.toString('utf8'),
		};
	}

	onApplicationShutdown(): Promise<void> {
		return this.client.close();
	}
}
