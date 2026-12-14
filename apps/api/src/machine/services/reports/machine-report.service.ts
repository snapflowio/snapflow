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
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type {
	MachineDiagnosticsDto,
	MachineLocalBenchmarkDto,
	MachinePaymentHoldsDto,
} from '../../dto/machine-report.dto';
import { Machine } from '../../entities/machine.entity';
import type { MachineReport } from '../../entities/machine-report.embeddable';
import { assertDiagnosticsPlausible } from '../../utils/reports/machine-report.util';

@Injectable()
export class MachineReportService {
	constructor(private readonly entityManager: EntityManager) {}

	async recordDiagnostics(
		machineId: string,
		diagnostics: MachineDiagnosticsDto
	): Promise<void> {
		assertDiagnosticsPlausible(
			diagnostics,
			await databaseNow(this.entityManager.fork())
		);
		await this.record(machineId, { diagnostics });
	}

	recordPaymentHolds(
		machineId: string,
		paymentHolds: MachinePaymentHoldsDto
	): Promise<void> {
		return this.record(machineId, { paymentHolds });
	}

	recordLocalBenchmark(
		machineId: string,
		localBenchmark: MachineLocalBenchmarkDto
	): Promise<void> {
		return this.record(machineId, { localBenchmark });
	}

	private async record(
		machineId: string,
		report: Partial<MachineReport>
	): Promise<void> {
		const manager = this.entityManager.fork();
		const machine = await manager.findOneOrFail(
			Machine,
			{ id: machineId },
			{ fields: ['report'] }
		);
		Object.assign(machine.report, report);
		await manager.flush();
	}
}
