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
import { MachineTrustHoldReason } from '../../billing/constants/machine-trust.constants';
import { MachineAssessment } from '../../machine/entities/machine-assessment.entity';

const TRUST_HOLD_REASONS_SQL = `'${JSON.stringify(Object.values(MachineTrustHoldReason))}'::jsonb`;

interface CurrentAssessmentOptions {
	customerOrganizationId?: string | null;
	lockMode?: LockMode;
}

export function customerAssessmentSql(
	assessmentAlias: string,
	machineAlias: string
): string {
	return `(${assessmentAlias}.qualified = true
			OR (${machineAlias}."organizationId" = ?
				AND ${assessmentAlias}."qualificationReasons" <@ ${TRUST_HOLD_REASONS_SQL}))
		AND ${assessmentAlias}."qualificationExpiresAt" > transaction_timestamp()`;
}

export async function findCurrentMachineAssessment(
	manager: EntityManager,
	machineId: string,
	options: CurrentAssessmentOptions = {}
): Promise<MachineAssessment | null> {
	const assessment = await manager.findOne(
		MachineAssessment,
		{ machineId },
		options.lockMode === undefined ? {} : { lockMode: options.lockMode }
	);
	if (!assessment) return null;
	const [row] = await manager.execute<{ current: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM machine_assessment assessment
			JOIN machine ON machine.id = assessment."machineId"
			WHERE assessment."machineId" = ? AND ${customerAssessmentSql('assessment', 'machine')}
		) AS current`,
		[machineId, options.customerOrganizationId ?? null]
	);
	return row?.current === true ? assessment : null;
}
