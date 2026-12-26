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
	type CreateSshKey,
	createSshKey,
	deleteSshKey,
	deleteSshKnownHost,
	getSshKey,
	listSshKeys,
	listSshKnownHosts,
	type UpdateSshKey,
	updateSshKey,
} from '@snapflow/api-client';
import { ApiResource, type RequestOptions } from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class SshKeys extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listSshKeys, {}, options);
	}

	create(body: CreateSshKey, options?: RequestOptions) {
		return this.request(createSshKey, { body }, options);
	}
}

export class SshKey extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(getSshKey, { path: { sshKeyId: this.id } }, options);
	}

	update(body: UpdateSshKey, options?: RequestOptions) {
		return this.request(
			updateSshKey,
			{ path: { sshKeyId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(deleteSshKey, { path: { sshKeyId: this.id } }, options);
	}
}

export class SshKnownHosts extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listSshKnownHosts, {}, options);
	}
}

export class SshKnownHost extends ResourceHandle {
	delete(options?: RequestOptions) {
		return this.request(
			deleteSshKnownHost,
			{ path: { knownHostId: this.id } },
			options
		);
	}
}
