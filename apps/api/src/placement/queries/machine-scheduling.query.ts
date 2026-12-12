/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { customerAssessmentSql } from '../../marketplace/queries/machine-assessment.query';

const SCHEDULABLE_MACHINE_EXISTS_SQL = `SELECT EXISTS (
	SELECT 1 FROM machine
	WHERE machine.unschedulable = false AND machine.draining = false
) AS exists`;

const CURRENT_ASSESSMENT_EXISTS_SQL = `SELECT EXISTS (
	SELECT 1 FROM machine_assessment assessment
	JOIN machine ON machine.id = assessment."machineId"
	WHERE assessment."machineId" = ? AND ${customerAssessmentSql('assessment', 'machine')}
) AS exists`;

async function exists(
	manager: EntityManager,
	sql: string,
	bindings: readonly unknown[]
): Promise<boolean> {
	const [row] = await manager.execute<{ exists: boolean }[]>(sql, [
		...bindings,
	]);
	return row?.exists === true;
}

export function schedulableMachineExists(
	manager: EntityManager
): Promise<boolean> {
	return exists(manager, SCHEDULABLE_MACHINE_EXISTS_SQL, []);
}

export function currentAssessmentExists(
	manager: EntityManager,
	machineId: string,
	customerOrganizationId: string
): Promise<boolean> {
	return exists(manager, CURRENT_ASSESSMENT_EXISTS_SQL, [
		machineId,
		customerOrganizationId,
	]);
}
