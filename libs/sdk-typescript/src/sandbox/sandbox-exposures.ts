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
	type CreateExposureDto,
	createSandboxExposure,
	deleteSandboxExposure,
	ExposureDesiredState,
	type ExposureDto,
	ExposureKind,
	getSandboxExposure,
	listSandboxExposures,
	type UpdateExposureDto,
	updateSandboxExposure,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import { IDEMPOTENCY_KEY_HEADER } from '../utils/http.js';
import {
	type IdempotentOperationOptions,
	resolveIdempotencyKey,
} from '../utils/idempotency.js';

export type ExposurePolicy = CreateExposureDto['policy'];

export type CreateExposureParams = CreateExposureDto;

export type UpdateExposureParams = UpdateExposureDto;

export class SandboxExposures {
	constructor(
		private readonly sandboxId: string,
		private readonly client: Client
	) {}

	async list(): Promise<ExposureDto[]> {
		const response = await listSandboxExposures({
			client: this.client,
			path: { sandboxId: this.sandboxId },
		});
		return response.data;
	}

	async findPreview(port: number): Promise<ExposureDto | undefined> {
		return (await this.list()).find(
			(exposure) =>
				exposure.kind === ExposureKind.Http &&
				!exposure.systemService &&
				exposure.targetPort === port &&
				exposure.desiredState !== ExposureDesiredState.Deleted
		);
	}

	async get(exposureId: string): Promise<ExposureDto> {
		const response = await getSandboxExposure({
			client: this.client,
			path: { sandboxId: this.sandboxId, exposureId },
		});
		return response.data;
	}

	async create(
		params: CreateExposureParams,
		options: IdempotentOperationOptions = {}
	): Promise<ExposureDto> {
		const response = await createSandboxExposure({
			client: this.client,
			path: { sandboxId: this.sandboxId },
			headers: {
				[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(options.idempotencyKey),
			},
			body: params,
		});
		return response.data;
	}

	async update(
		exposureId: string,
		params: UpdateExposureParams
	): Promise<ExposureDto> {
		const response = await updateSandboxExposure({
			client: this.client,
			path: { sandboxId: this.sandboxId, exposureId },
			body: params,
		});
		return response.data;
	}

	async delete(exposureId: string): Promise<void> {
		await deleteSandboxExposure({
			client: this.client,
			path: { sandboxId: this.sandboxId, exposureId },
		});
	}
}
