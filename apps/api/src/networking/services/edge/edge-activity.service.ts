/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { WorkloadActivityService } from '../../../workload/services/runtime/workload-activity.service';
import {
	type AccessSessionObservation,
	ProtectedAccessSessionService,
} from '../protected-access/protected-access-session.service';

@Injectable()
export class EdgeActivityService {
	private readonly logger = new Logger(EdgeActivityService.name);

	constructor(
		private readonly sessions: ProtectedAccessSessionService,
		private readonly sandboxActivity: WorkloadActivityService
	) {}

	async observeAccessSessions(
		edgeId: string,
		sessionIds: string[],
		observedAt: Date
	): Promise<Omit<AccessSessionObservation, 'activeWorkloadIds'>> {
		const { activeWorkloadIds, ...decisions } = await this.sessions.observe(
			edgeId,
			sessionIds,
			observedAt
		);
		await this.recordWorkloadActivity(activeWorkloadIds, observedAt);
		return decisions;
	}

	async recordWorkloadActivity(
		workloadIds: string[],
		observedAt: Date
	): Promise<void> {
		try {
			await this.sandboxActivity.updateLastActivityAtMany(
				[...new Set(workloadIds)],
				observedAt
			);
		} catch (error) {
			this.logger.warn(
				`Could not record sandbox activity from Edge traffic: ${errorMessage(error)}`
			);
		}
	}
}
