/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import {
	addMilliseconds,
	millisecondsBetween,
} from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	MACHINE_USAGE_MAX_CLOCK_SKEW_MILLISECONDS,
	MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS,
} from '../../../machine/constants/machine-usage.constants';
import type { MachineSession } from '../../../machine/entities/machine-session.entity';
import { MachineApiErrorCode } from '../../../machine/enums/machine-api-error-code.enum';
import { MachineSessionService } from '../../../machine/services/connection/machine-session.service';
import { MachineVolumeReading } from '../../../usage/entities/machine-volume-reading.entity';
import { VolumeUsagePeriod } from '../../../usage/entities/volume-usage-period.entity';
import { machineVolumeReadingIsValid } from '../../../usage/utils/evidence/machine-volume-reading.util';
import type {
	AcceptedMachineVolumeReadingsDto,
	MachineVolumeReadingsDto,
} from '../../dto/machine-volume-reading.dto';

@Injectable()
export class MachineVolumeReadingService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessions: MachineSessionService
	) {}

	async record(
		machineId: string,
		session: MachineSession,
		{ readings }: MachineVolumeReadingsDto
	): Promise<AcceptedMachineVolumeReadingsDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const observedAt = await databaseNow(manager);
			const { identityPublicKey } = await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				observedAt
			);
			if (!identityPublicKey) {
				throw new BadRequestException(
					apiError(
						MachineApiErrorCode.IDENTITY_KEY_INVALID,
						'The machine has no enrolled identity key. Re-enroll the machine.'
					)
				);
			}
			const signed = readings.map((reading) => ({
				...reading,
				machineId,
				signerPublicKey: identityPublicKey,
			}));
			for (const reading of signed) {
				if (
					!withinClockSkew(reading.sampledAt, observedAt) ||
					!machineVolumeReadingIsValid(identityPublicKey, reading)
				) {
					throw new BadRequestException(
						apiError(
							MachineApiErrorCode.USAGE_RECEIPT_INVALID,
							`The reading of volume ${reading.volumeId} is not signed by this machine or its clock is off. Check the clock of the machine.`
						)
					);
				}
			}
			const billed = await this.billedVolumes(
				manager,
				machineId,
				readings.map(({ volumeId }) => volumeId),
				observedAt
			);
			const accepted = signed.filter(({ volumeId }) => billed.has(volumeId));
			if (accepted.length > 0) {
				await manager.upsertMany(MachineVolumeReading, accepted, {
					onConflictFields: ['machineId', 'volumeId', 'sampledAt'],
					onConflictAction: 'ignore',
				});
			}
			return { accepted: accepted.length };
		});
	}

	private async billedVolumes(
		manager: EntityManager,
		machineId: string,
		volumeIds: readonly string[],
		observedAt: Date
	): Promise<Set<string>> {
		const periods = await manager.find(
			VolumeUsagePeriod,
			{
				machineId,
				volumeId: { $in: [...new Set(volumeIds)] },
				$or: [
					{ endAt: null },
					{
						endAt: {
							$gte: addMilliseconds(
								observedAt,
								-MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS
							),
						},
					},
				],
			},
			{ fields: ['volumeId'] }
		);
		return new Set(periods.map(({ volumeId }) => volumeId));
	}
}

function withinClockSkew(sampledAt: Date, observedAt: Date): boolean {
	const ageMillis = millisecondsBetween(sampledAt, observedAt);
	return (
		ageMillis >= -MACHINE_USAGE_MAX_CLOCK_SKEW_MILLISECONDS &&
		ageMillis <=
			MACHINE_USAGE_MAX_CLOCK_SKEW_MILLISECONDS +
				MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS
	);
}
