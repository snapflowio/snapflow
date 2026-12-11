/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
	deployTemplate,
	getTemplate,
	listTemplates,
	quoteTemplate,
	type Template,
	TemplateDeploymentPhase,
	type TemplateQuote,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import { toPlacementRequest } from './snapflow/create-sandbox-request.js';
import {
	type DeployTemplateOptions,
	type DeployTemplateParams,
	type QuoteTemplateParams,
	TemplateDeployWaitFor,
} from './template.types.js';
import {
	DEFAULT_TEMPLATE_TIMEOUT_SECONDS,
	TemplateDeployment,
} from './template-deployment.js';
import { TemplateDeploymentService } from './template-deployments.js';
import type { AbortOptions } from './utils/async.js';
import { IDEMPOTENCY_KEY_HEADER, requestSignal } from './utils/http.js';
import { resolveIdempotencyKey } from './utils/idempotency.js';
import { assertNonNegativeTimeout, Deadline } from './utils/timeout.js';

export class TemplateService {
	public readonly deployments: TemplateDeploymentService;

	constructor(private readonly client: Client) {
		this.deployments = new TemplateDeploymentService(client);
	}

	public async list({ signal }: AbortOptions = {}): Promise<Template[]> {
		const response = await listTemplates({ client: this.client, signal });
		return response.data;
	}

	public async get(
		templateId: string,
		{ signal }: AbortOptions = {}
	): Promise<Template> {
		const response = await getTemplate({
			client: this.client,
			path: { templateId },
			signal,
		});
		return response.data;
	}

	public async quote(
		templateId: string,
		{ placement, ...params }: QuoteTemplateParams = {},
		{ signal }: AbortOptions = {}
	): Promise<TemplateQuote> {
		const response = await quoteTemplate({
			client: this.client,
			path: { templateId },
			body: { ...params, placement: toPlacementRequest(placement) },
			signal,
		});
		return response.data;
	}

	public async deploy(
		templateId: string,
		{ placement, ...params }: DeployTemplateParams,
		{
			waitFor = TemplateDeployWaitFor.READY,
			timeout = DEFAULT_TEMPLATE_TIMEOUT_SECONDS,
			idempotencyKey,
			signal,
		}: DeployTemplateOptions = {}
	): Promise<TemplateDeployment> {
		signal?.throwIfAborted();
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const response = await deployTemplate({
			client: this.client,
			path: { templateId },
			headers: {
				[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(idempotencyKey),
			},
			body: { ...params, placement: toPlacementRequest(placement) },
			signal: requestSignal(timeout, signal),
		});
		const deployment = new TemplateDeployment(response.data, this.client);
		if (waitFor === TemplateDeployWaitFor.READY) {
			await deployment.waitUntil(TemplateDeploymentPhase.Ready, {
				timeout: deadline.remainingTimeoutSeconds(),
				signal,
			});
		}
		return deployment;
	}
}
