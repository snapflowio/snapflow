/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { WorkloadPersistenceEvents } from '../../workload/constants/workload-persistence-events.constants';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { WorkloadPersistedUpdateEvent } from '../../workload/events/workload-persisted-update.event';
import { ServiceEnvironmentNetworkService } from '../services/configuration/service-environment-network.service';

const NETWORKED_OWNERS: ReadonlySet<WorkloadOwnerKind> = new Set([
	WorkloadOwnerKind.SERVICE,
	WorkloadOwnerKind.PREVIEW,
]);

@Injectable()
export class ServiceEnvironmentNetworkListener {
	constructor(private readonly network: ServiceEnvironmentNetworkService) {}

	@OnAsyncEvent({ event: WorkloadPersistenceEvents.UPDATED })
	async handleUpdated({
		manager,
		workload,
	}: WorkloadPersistedUpdateEvent): Promise<void> {
		if (!NETWORKED_OWNERS.has(workload.ownerKind)) return;
		await this.network.reconcileMachines(manager, [workload.machineId]);
	}
}
