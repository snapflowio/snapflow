/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BYTES_PER_GIGABYTE } from '../../../billing/constants/billing.constants';
import { formatStatementMonth } from '../../../billing/utils/reporting/billing-statement.util';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { MachineListing } from '../../../marketplace/entities/machine-listing.entity';
import type { MachineTrafficReportDto } from '../../dto/machine-host-report.dto';
import {
	clearPreviousMonthTrafficCaps,
	platformObservedTrafficBytes,
} from '../../queries/machine-traffic.query';
import { assertTrafficReportPlausible } from '../../utils/reports/machine-host-report.util';

@Injectable()
export class MachineTrafficService {
	constructor(private readonly entityManager: EntityManager) {}

	async record(
		machineId: string,
		report: MachineTrafficReportDto
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const listing = await manager.findOne(
				MachineListing,
				{ machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!listing) return;
			const now = await databaseNow(manager);
			assertTrafficReportPlausible(report, now);
			const currentMonth = formatStatementMonth(now);
			if (report.month > currentMonth) return;
			if (
				listing.trafficMonth !== null &&
				listing.trafficMonth <= currentMonth &&
				report.month < listing.trafficMonth
			) {
				return;
			}
			const bytes = await this.monthBytes(manager, listing, report);
			listing.trafficMonth = report.month;
			listing.trafficBytes = bytes.toString();
			if (report.month !== currentMonth) return;
			const capReached =
				listing.monthlyTrafficCapGb !== null &&
				bytes >=
					BigInt(listing.monthlyTrafficCapGb) * BigInt(BYTES_PER_GIGABYTE);
			listing.trafficCapReachedAt = capReached
				? (listing.trafficCapReachedAt ?? now)
				: null;
		});
	}

	private async monthBytes(
		manager: EntityManager,
		listing: MachineListing,
		report: MachineTrafficReportDto
	): Promise<bigint> {
		const recorded =
			listing.trafficMonth === report.month && listing.trafficBytes !== null
				? [BigInt(listing.trafficBytes)]
				: [];
		return maxBigInt(
			BigInt(report.bytes),
			...recorded,
			...(await platformObservedTrafficBytes(
				manager,
				listing.machineId,
				report.month
			))
		);
	}

	async resetMonthly(): Promise<void> {
		await clearPreviousMonthTrafficCaps(this.entityManager.fork());
	}
}
