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
	getSecret,
	type ListSecretVersionsResponses,
	listSecretVersions,
	type RevokeSecretVersionResponses,
	revokeSecretVersion,
	type SecretDto,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import { ifMatchHeaders, type ResponseBody } from './utils/http.js';

export type SecretVersionPage = ResponseBody<ListSecretVersionsResponses>;

export type SecretVersion = ResponseBody<RevokeSecretVersionResponses>;

export class SecretService {
	constructor(private readonly client: Client) {}

	async get(secretId: string): Promise<SecretDto> {
		const response = await getSecret({
			client: this.client,
			path: { secretId },
		});
		return response.data;
	}

	async listVersions(
		secretId: string,
		cursor?: string,
		limit?: number
	): Promise<SecretVersionPage> {
		const response = await listSecretVersions({
			client: this.client,
			path: { secretId },
			query: { cursor, limit },
		});
		return response.data;
	}

	async revokeVersion(
		secret: Pick<SecretDto, 'id' | 'resourceVersion'>,
		version: number
	): Promise<SecretVersion> {
		const response = await revokeSecretVersion({
			client: this.client,
			path: { secretId: secret.id, version },
			headers: ifMatchHeaders(secret.resourceVersion),
		});
		return response.data;
	}
}
