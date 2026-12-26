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
	type ControlGpuCard,
	controlMachineGpuCard,
	deleteMachine,
	freeMachineDiskSpace,
	getMachineById,
	getMachineDiskCleanup,
	getMachineThresholds,
	getMachineTrust,
	type ListMachinesData,
	listMachines,
	type MachineHostSettings,
	type MachineThresholds,
	revokeMachineIdentity,
	setMachineHostSettings,
	setMachineThresholds,
	type UpdateMachineDraining,
	type UpdateMachineScheduling,
	updateMachineDraining,
	updateMachineScheduling,
} from '@snapflow/api-client';
import {
	ApiResource,
	type ListQueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class Machines extends ApiResource {
	list(query: ListQueryOf<ListMachinesData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listMachines, { query: { ...query, cursor } }, options)
		);
	}
}

export class Machine extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(getMachineById, { path: { id: this.id } }, options);
	}

	delete(options?: RequestOptions) {
		return this.request(deleteMachine, { path: { id: this.id } }, options);
	}

	setDraining(body: UpdateMachineDraining, options?: RequestOptions) {
		return this.request(
			updateMachineDraining,
			{ path: { id: this.id }, body },
			options
		);
	}

	setScheduling(body: UpdateMachineScheduling, options?: RequestOptions) {
		return this.request(
			updateMachineScheduling,
			{ path: { id: this.id }, body },
			options
		);
	}

	setHostSettings(body: MachineHostSettings, options?: RequestOptions) {
		return this.request(
			setMachineHostSettings,
			{ path: { id: this.id }, body },
			options
		);
	}

	controlGpu(body: ControlGpuCard, options?: RequestOptions) {
		return this.request(
			controlMachineGpuCard,
			{ path: { id: this.id }, body },
			options
		);
	}

	revokeIdentity(options?: RequestOptions) {
		return this.request(
			revokeMachineIdentity,
			{ path: { id: this.id } },
			options
		);
	}

	thresholds(options?: RequestOptions) {
		return this.request(
			getMachineThresholds,
			{ path: { machineId: this.id } },
			options
		);
	}

	setThresholds(body: MachineThresholds, options?: RequestOptions) {
		return this.request(
			setMachineThresholds,
			{ path: { machineId: this.id }, body },
			options
		);
	}

	trust(options?: RequestOptions) {
		return this.request(
			getMachineTrust,
			{ path: { machineId: this.id } },
			options
		);
	}

	diskCleanup(options?: RequestOptions) {
		return this.request(
			getMachineDiskCleanup,
			{ path: { machineId: this.id } },
			options
		);
	}

	freeDiskSpace(options?: RequestOptions) {
		return this.request(
			freeMachineDiskSpace,
			{ path: { machineId: this.id } },
			options
		);
	}
}
