/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { IsolationLevel } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { HostDailyEarningsDto } from '../../dto/payouts/host-daily-earnings.dto';
import { hostDailyEarnings } from '../../queries/payouts/host-daily-earnings.query';
import {
	hostDailyEarningsWindow,
	hostEarningsQueryStart,
} from '../../utils/payouts/host-daily-earnings.util';

@Injectable()
export class HostEarningsHistoryService {
	constructor(private readonly entityManager: EntityManager) {}

	daily(organizationId: string, days: number): Promise<HostDailyEarningsDto> {
		return this.entityManager.transactional(
			async (manager) => {
				const observedAt = await databaseNow(manager);
				return hostDailyEarningsWindow(
					observedAt,
					days,
					await hostDailyEarnings(
						manager,
						organizationId,
						hostEarningsQueryStart(observedAt, days)
					)
				);
			},
			{ isolationLevel: IsolationLevel.REPEATABLE_READ, readOnly: true }
		);
	}
}
