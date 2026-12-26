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
	getHostProfile,
	getHostTaxProfile,
	type ListHostMachinesData,
	listHostMachines,
	listUnmetDemand,
	type UpdateHostProfile,
	updateHostProfile,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type ListQueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { EnrollmentKey, EnrollmentKeys } from './enrollment-keys';
import { HostMachine } from './host-machine';

export class HostProfile extends ApiResource {
	get(options?: RequestOptions) {
		return this.request(getHostProfile, {}, options);
	}

	update(body: UpdateHostProfile, options?: RequestOptions) {
		return this.request(updateHostProfile, { body }, options);
	}

	taxProfile(options?: RequestOptions) {
		return this.request(getHostTaxProfile, {}, options);
	}
}

export class HostMachines extends ApiResource {
	list(
		query: ListQueryOf<ListHostMachinesData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(listHostMachines, { query: { ...query, cursor } }, options)
		);
	}
}

export class Host extends ApiResource {
	readonly profile: HostProfile;
	readonly machines: HostMachines;
	readonly enrollmentKeys: EnrollmentKeys;

	constructor(context: ApiContext) {
		super(context);
		this.profile = new HostProfile(context);
		this.machines = new HostMachines(context);
		this.enrollmentKeys = new EnrollmentKeys(context);
	}

	demand(options?: RequestOptions) {
		return this.request(listUnmetDemand, {}, options);
	}

	machine(machineId: string): HostMachine {
		return new HostMachine(this.context, machineId);
	}

	enrollmentKey(keyId: string): EnrollmentKey {
		return new EnrollmentKey(this.context, keyId);
	}
}
