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
	type GetSandboxSecretBindingsResponses,
	getSandboxSecretBindings,
	type ReplaceSandboxSecretBindingsDto,
	replaceSandboxSecretBindings,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import {
	IDEMPOTENCY_KEY_HEADER,
	ifMatchHeaders,
	type ResponseBody,
} from '../utils/http.js';
import {
	type IdempotentOperationOptions,
	resolveIdempotencyKey,
} from '../utils/idempotency.js';

export type SandboxSecretBindingSet =
	ResponseBody<GetSandboxSecretBindingsResponses>;

export class SandboxSecretBindings {
	constructor(
		private readonly sandboxId: string,
		private readonly client: Client
	) {}

	async get(): Promise<SandboxSecretBindingSet> {
		const response = await getSandboxSecretBindings({
			client: this.client,
			path: { sandboxId: this.sandboxId },
		});
		return response.data;
	}

	async replace(
		bindings: ReplaceSandboxSecretBindingsDto['bindings'],
		resourceVersion: number,
		options: IdempotentOperationOptions = {}
	): Promise<SandboxSecretBindingSet> {
		const response = await replaceSandboxSecretBindings({
			client: this.client,
			path: { sandboxId: this.sandboxId },
			headers: {
				[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(options.idempotencyKey),
				...ifMatchHeaders(resourceVersion),
			},
			body: { bindings },
		});
		return response.data;
	}
}
