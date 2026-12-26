/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineAssessment } from '../../machine/entities/machine-assessment.entity';
import { isolationProvenSql } from '../../machine/queries/machine-isolation.query';

export function currentAssessmentSql(
	assessmentAlias: string,
	machineAlias: string
): string {
	return `${assessmentAlias}.qualified = true AND ${isolationProvenSql(machineAlias)}
		AND ${assessmentAlias}."qualificationExpiresAt" > transaction_timestamp()`;
}

export async function findCurrentMachineAssessment(
	manager: EntityManager,
	machineId: string,
	lockMode?: LockMode
): Promise<MachineAssessment | null> {
	const assessment = await manager.findOne(
		MachineAssessment,
		{ machineId },
		lockMode === undefined ? {} : { lockMode }
	);
	if (!assessment) return null;
	const [row] = await manager.execute<{ current: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM machine_assessment assessment
			JOIN machine ON machine.id = assessment."machineId"
			WHERE assessment."machineId" = ? AND ${currentAssessmentSql('assessment', 'machine')}
		) AS current`,
		[machineId]
	);
	return row?.current === true ? assessment : null;
}
