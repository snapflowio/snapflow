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
	type CreateSecret,
	type CreateSecretVersion,
	createSecret,
	createSecretVersion,
	deleteSecret,
	getSecret,
	type ListSecretsData,
	type ListSecretVersionsData,
	listSecrets,
	listSecretVersions,
	revokeSecretVersion,
	type Secret as SecretInfo,
	type UpdateSecret,
	updateSecret,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	idempotencyHeaders,
	type ListQueryOf,
	type RequestOptions,
} from './core/api-resource';
import { ResourceHandle } from './core/scope';
import { ifMatchHeaders } from './utils/http';

export type SecretVersionRef = Pick<SecretInfo, 'resourceVersion'>;

export class Secrets extends ApiResource {
	list(query: ListQueryOf<ListSecretsData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listSecrets, { query: { ...query, cursor } }, options)
		);
	}

	create(body: CreateSecret, options?: RequestOptions) {
		return this.request(
			createSecret,
			{ headers: idempotencyHeaders(options), body },
			options
		);
	}
}

export class SecretVersions extends ResourceHandle {
	list(
		query: ListQueryOf<ListSecretVersionsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listSecretVersions,
				{ path: { secretId: this.id }, query: { ...query, cursor } },
				options
			)
		);
	}

	create(body: CreateSecretVersion, options?: RequestOptions) {
		return this.request(
			createSecretVersion,
			{
				path: { secretId: this.id },
				headers: idempotencyHeaders(options),
				body,
			},
			options
		);
	}
}

export class SecretVersion extends ApiResource {
	constructor(
		context: ApiContext,
		readonly secretId: string,
		readonly version: number
	) {
		super(context);
	}

	revoke(current: SecretVersionRef, options?: RequestOptions) {
		return this.request(
			revokeSecretVersion,
			{
				path: { secretId: this.secretId, version: this.version },
				headers: ifMatchHeaders(current.resourceVersion),
			},
			options
		);
	}
}

export class Secret extends ResourceHandle {
	readonly versions: SecretVersions;

	constructor(context: ApiContext, id: string) {
		super(context, id);
		this.versions = new SecretVersions(context, id);
	}

	version(version: number): SecretVersion {
		return new SecretVersion(this.context, this.id, version);
	}

	get(options?: RequestOptions) {
		return this.request(getSecret, { path: { secretId: this.id } }, options);
	}

	update(
		current: SecretVersionRef,
		body: UpdateSecret,
		options?: RequestOptions
	) {
		return this.request(
			updateSecret,
			{
				path: { secretId: this.id },
				headers: ifMatchHeaders(current.resourceVersion),
				body,
			},
			options
		);
	}

	delete(current: SecretVersionRef, options?: RequestOptions) {
		return this.request(
			deleteSecret,
			{
				path: { secretId: this.id },
				headers: ifMatchHeaders(current.resourceVersion),
			},
			options
		);
	}
}
