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
	getSandboxSecretBindings,
	type ReplaceSandboxSecretBindings,
	replaceSandboxSecretBindings,
	type SandboxSecretBindingSet,
} from '@snapflow/api-client';
import { idempotencyHeaders, type RequestOptions } from '../core/api-resource';
import { ScopedResource } from '../core/scope';
import { ifMatchHeaders } from '../utils/http';

export class SandboxSecretBindings extends ScopedResource {
	async get(options?: RequestOptions) {
		return this.request(
			getSandboxSecretBindings,
			{ path: { sandboxId: await this.scopeId(options) } },
			options
		);
	}

	async replace(
		current: Pick<SandboxSecretBindingSet, 'resourceVersion'>,
		body: ReplaceSandboxSecretBindings,
		options?: RequestOptions
	) {
		return this.request(
			replaceSandboxSecretBindings,
			{
				path: { sandboxId: await this.scopeId(options) },
				headers: {
					...idempotencyHeaders(options),
					...ifMatchHeaders(current.resourceVersion),
				},
				body,
			},
			options
		);
	}
}
