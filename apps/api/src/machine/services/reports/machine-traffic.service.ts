/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BYTES_PER_GIGABYTE } from '../../../billing/constants/billing.constants';
import { formatStatementMonth } from '../../../billing/utils/reporting/billing-statement.util';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { MachineTrafficReportDto } from '../../dto/machine-report.dto';
import {
	clearPreviousMonthTrafficCaps,
	lockMachineTraffic,
	type MachineTrafficState,
	type MachineTrafficUpdate,
	type PlatformObservedTraffic,
	platformObservedTraffic,
	updateMachineTraffic,
} from '../../queries/machine-traffic.query';
import { assertTrafficReportPlausible } from '../../utils/reports/machine-report.util';

function supersededReport(
	listing: MachineTrafficState,
	report: MachineTrafficReportDto,
	currentMonth: string
): boolean {
	return (
		report.month > currentMonth ||
		(listing.trafficMonth !== null &&
			listing.trafficMonth <= currentMonth &&
			report.month < listing.trafficMonth)
	);
}

function storedBytes(value: string | null): bigint {
	return value === null ? 0n : BigInt(value);
}

function capReachedAt(
	listing: MachineTrafficState,
	bytes: bigint,
	now: Date
): MachineTrafficUpdate['trafficCapReachedAt'] {
	if (listing.monthlyTrafficCapGb === null) return null;
	const cap = BigInt(listing.monthlyTrafficCapGb) * BigInt(BYTES_PER_GIGABYTE);
	return bytes >= cap ? (listing.trafficCapReachedAt ?? now) : null;
}

function nextTraffic(
	listing: MachineTrafficState,
	report: MachineTrafficReportDto,
	observed: PlatformObservedTraffic,
	current: { month: string; now: Date }
): MachineTrafficUpdate {
	const incremental =
		listing.trafficMonth === report.month &&
		listing.trafficObservedThrough !== null;
	const edgeBytes =
		observed.edgeBytes +
		(incremental ? storedBytes(listing.trafficEdgeObservedBytes) : 0n);
	const receiptBytes =
		observed.receiptBytes +
		(incremental ? storedBytes(listing.trafficReceiptObservedBytes) : 0n);
	const recorded =
		listing.trafficMonth === report.month
			? storedBytes(listing.trafficBytes)
			: 0n;
	const bytes = maxBigInt(
		BigInt(report.bytes),
		recorded,
		edgeBytes,
		receiptBytes
	);
	return {
		trafficMonth: report.month,
		trafficBytes: bytes,
		trafficCapReachedAt:
			report.month === current.month
				? capReachedAt(listing, bytes, current.now)
				: listing.trafficCapReachedAt,
		trafficObservedThrough: observed.observedThrough,
		trafficEdgeObservedBytes: edgeBytes,
		trafficReceiptObservedBytes: receiptBytes,
	};
}

@Injectable()
export class MachineTrafficService {
	constructor(private readonly entityManager: EntityManager) {}

	async record(
		machineId: string,
		report: MachineTrafficReportDto
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const listing = await lockMachineTraffic(manager, machineId);
			if (!listing) return;
			const now = await databaseNow(manager);
			assertTrafficReportPlausible(report, now);
			const month = formatStatementMonth(now);
			if (supersededReport(listing, report, month)) return;
			const observed = await platformObservedTraffic(
				manager,
				machineId,
				report.month,
				listing.trafficMonth === report.month
					? listing.trafficObservedThrough
					: null
			);
			await updateMachineTraffic(
				manager,
				machineId,
				nextTraffic(listing, report, observed, { month, now })
			);
		});
	}

	async resetMonthly(): Promise<void> {
		await clearPreviousMonthTrafficCaps(this.entityManager.fork());
	}
}
