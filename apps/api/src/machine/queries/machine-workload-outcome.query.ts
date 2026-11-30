/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	MACHINE_WORKLOAD_OUTCOME_REFRESH_MINUTES,
	type MachineAttributionSubject,
	type MachineWorkloadOutcomeClass,
} from '../constants/machine-reliability.constants';

const SUBJECT_OUTCOME_UPSERT_SQL = `INSERT INTO machine_workload_outcome ("subjectKind", subject, host, "outcomeClass", "lastObservedAt")
	VALUES (?, ?, ?, ?, ?)
	ON CONFLICT ("subjectKind", subject, host, "outcomeClass") DO UPDATE
	SET "lastObservedAt" = excluded."lastObservedAt"
	WHERE machine_workload_outcome."lastObservedAt" < excluded."lastObservedAt" - (? * interval '1 minute')`;

export interface WorkloadOutcomeObservation {
	subjectKind: MachineAttributionSubject;
	subject: string;
	host: string;
	outcomeClass: MachineWorkloadOutcomeClass;
	observedAt: Date;
}

export async function upsertWorkloadOutcome(
	manager: EntityManager,
	observation: WorkloadOutcomeObservation
): Promise<void> {
	await manager.execute(SUBJECT_OUTCOME_UPSERT_SQL, [
		observation.subjectKind,
		observation.subject,
		observation.host,
		observation.outcomeClass,
		observation.observedAt,
		MACHINE_WORKLOAD_OUTCOME_REFRESH_MINUTES,
	]);
}
