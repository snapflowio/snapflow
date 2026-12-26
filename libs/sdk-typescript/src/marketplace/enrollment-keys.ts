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
	type CreateMachineEnrollmentKey,
	createMachineEnrollmentKey,
	listMachineEnrollmentKeys,
	revokeMachineEnrollmentKey,
} from '@snapflow/api-client';
import { ApiResource, type RequestOptions } from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export type EnrollmentKeySettings = Omit<CreateMachineEnrollmentKey, 'name'>;

export class EnrollmentKeys extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listMachineEnrollmentKeys, {}, options);
	}

	create(
		name: string,
		settings: EnrollmentKeySettings = {},
		options?: RequestOptions
	) {
		return this.request(
			createMachineEnrollmentKey,
			{ body: { ...settings, name } },
			options
		);
	}
}

export class EnrollmentKey extends ResourceHandle {
	revoke(options?: RequestOptions) {
		return this.request(
			revokeMachineEnrollmentKey,
			{ path: { keyId: this.id } },
			options
		);
	}
}
