/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	Injectable,
	Logger,
	ServiceUnavailableException,
} from '@nestjs/common';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import { apiError } from '../../common/utils/error/api-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { SettingsService } from '../../settings/services/settings.service';
import { Workload } from '../../workload/entities/workload.entity';
import type {
	MachineAbuseFindingDto,
	MachineAbuseReportDto,
} from '../dto/machine-abuse-report.dto';
import { AbuseLadderService } from './abuse-ladder.service';

@Injectable()
export class AbuseReportService {
	private readonly logger = new Logger(AbuseReportService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly ladder: AbuseLadderService
	) {}

	async record(
		machineId: string,
		report: MachineAbuseReportDto
	): Promise<void> {
		if (report.workloads.length === 0) return;
		const reported = new Map<string, MachineAbuseFindingDto[]>();
		for (const { workloadId, findings } of report.workloads) {
			reported.set(workloadId, [
				...(reported.get(workloadId) ?? []),
				...findings,
			]);
		}
		const [sandboxes, { abuseEnforcementMode }] = await Promise.all([
			this.entityManager
				.fork()
				.find(
					Workload,
					{ id: { $in: [...reported.keys()] }, machineId },
					{ fields: ['id', 'organizationId', 'name', 'ownerKind', 'ownerId'] }
				),
			this.settings.get(),
		]);
		const failed: string[] = [];
		for (const sandbox of sandboxes) {
			const findings = reported.get(sandbox.id);
			if (!findings) continue;
			try {
				await this.ladder.escalate(
					sandbox,
					machineId,
					findings,
					abuseEnforcementMode
				);
			} catch (error: unknown) {
				failed.push(sandbox.id);
				this.logger.error(
					`Could not record abuse signals of sandbox ${sandbox.id}: ${errorMessage(error)}`
				);
			}
		}
		if (failed.length > 0) {
			throw new ServiceUnavailableException(
				apiError(
					CommonErrorCode.SERVICE_UNAVAILABLE,
					`Could not record abuse signals for ${failed.length} of ${sandboxes.length} sandboxes. Send the report again.`
				)
			);
		}
	}
}
