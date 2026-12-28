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
import type { WorkloadPersistedEvent } from '../../workload/events/workload-persisted.event';
import { WorkloadAbuseHoldException } from '../../workload/exceptions/workload-abuse-hold.exception';
import { encodeWorkloadSpec } from '../../workload/utils/runtime/workload-runtime-spec.util';
import { lockOpenAbuseCase } from '../queries/open-abuse-case.query';
import {
	abuseCaseHolds,
	abuseCaseNetworkControls,
} from '../utils/abuse-controls.util';

@Injectable()
export class AbuseNewWorkloadListener {
	@OnAsyncEvent({ event: WorkloadPersistenceEvents.CREATED })
	async handleCreated({
		manager,
		workload,
	}: WorkloadPersistedEvent): Promise<void> {
		if (workload.ownerId === workload.id) return;
		const abuseCase = await lockOpenAbuseCase(manager, workload);
		if (!abuseCase) return;
		if (abuseCaseHolds(abuseCase)) throw new WorkloadAbuseHoldException();
		const controls = abuseCaseNetworkControls(abuseCase);
		if (!controls) return;
		Object.assign(workload, controls);
		if (workload.runtimeSpec) {
			Object.assign(
				workload,
				encodeWorkloadSpec(workload.runtimeSpec, workload)
			);
		}
		await manager.flush();
	}
}
