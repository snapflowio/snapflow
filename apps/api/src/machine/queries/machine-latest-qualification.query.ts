/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { MachineQualificationChallenge } from '../entities/machine-qualification-challenge.entity';
import type { MachineQualificationEvidence } from '../entities/machine-qualification-evidence.entity';

export type LatestMachineQualificationRow = Pick<
	MachineQualificationChallenge,
	'state' | 'reasonCode'
> & {
	checkResults: MachineQualificationEvidence['checkResults'] | null;
};

export async function latestMachineQualification(
	manager: EntityManager,
	machineId: string
): Promise<LatestMachineQualificationRow | null> {
	const [row] = await manager.execute<LatestMachineQualificationRow[]>(
		`SELECT challenge.state, challenge."reasonCode", evidence."checkResults"
		FROM machine_qualification_challenge challenge
		LEFT JOIN machine_qualification_evidence evidence ON evidence."challengeId" = challenge.id
		WHERE challenge."machineId" = ?
		ORDER BY challenge."issuedAt" DESC
		LIMIT 1`,
		[machineId]
	);
	return row ?? null;
}
