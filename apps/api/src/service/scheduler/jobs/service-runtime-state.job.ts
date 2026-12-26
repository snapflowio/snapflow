/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { SERVICE_RUNTIME_STATE_RECONCILIATION } from '../../constants/service.constants';
import { ServiceRuntimeStateService } from '../../services/runtime/service-runtime-state.service';

@Injectable()
export class ServiceRuntimeStateJob {
	constructor(private readonly runtimeStates: ServiceRuntimeStateService) {}

	@ScheduledJob(SERVICE_RUNTIME_STATE_RECONCILIATION.EXPRESSION, {
		name: SERVICE_RUNTIME_STATE_RECONCILIATION.JOB,
	})
	reconcile(): Promise<void> {
		return this.runtimeStates.reconcile();
	}
}
