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
	type CreateProtectedAccessGrant,
	createProtectedAccessGrant,
	ExposureDesiredState,
	ExposureKind,
	ensurePreviewExposure,
	listSandboxExposures,
	revokeProtectedAccessGrant,
} from '@snapflow/api-client';
import {
	type ApiContext,
	idempotencyHeaders,
	type RequestOptions,
} from '../core/api-resource';
import { type IdResolver, ScopedResource } from '../core/scope';
import { SnapflowNotFoundError } from '../errors/snapflow-error';

export class SandboxPreview extends ScopedResource {
	constructor(
		context: ApiContext,
		scopeId: IdResolver,
		readonly port: number
	) {
		super(context, scopeId);
	}

	async share(body: CreateProtectedAccessGrant = {}, options?: RequestOptions) {
		const sandboxId = await this.scopeId(options);
		const exposure = await this.request(
			ensurePreviewExposure,
			{ path: { sandboxId, port: this.port } },
			options
		);
		return this.request(
			createProtectedAccessGrant,
			{
				path: { sandboxId, exposureId: exposure.id },
				headers: idempotencyHeaders(options),
				body,
			},
			options
		);
	}

	async revoke(token: string, options?: RequestOptions) {
		const sandboxId = await this.scopeId(options);
		const exposures = await this.request(
			listSandboxExposures,
			{ path: { sandboxId } },
			options
		);
		const preview = exposures.find(
			(exposure) =>
				exposure.kind === ExposureKind.Http &&
				!exposure.systemService &&
				exposure.targetPort === this.port &&
				exposure.desiredState !== ExposureDesiredState.Deleted
		);
		if (!preview) {
			throw new SnapflowNotFoundError(
				`Sandbox ${sandboxId} has no preview on port ${this.port}`
			);
		}
		return this.request(
			revokeProtectedAccessGrant,
			{ path: { sandboxId, exposureId: preview.id, token } },
			options
		);
	}
}
