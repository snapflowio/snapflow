/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { type Address, getAddress } from 'viem';
import { OPEN_SANCTIONS_CASE_STATUSES } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';

export const DEPOSITING_SUBJECTS = [
	SanctionsSubjectKind.TEAM_SAFE,
	SanctionsSubjectKind.PAYER,
] as const;

export const STOPPED_HOLDER_OF_ADDRESS_SQL = `SELECT 1
	FROM sanctions_subject holder
	JOIN sanctions_case holding
	  ON holding."organizationId" = holder."organizationId"
	WHERE holder.address = subject.address
	  AND holder.kind IN (?)
	  AND holder."organizationId" <> subject."organizationId"
	  AND holding.status IN (?)
	  AND (holding.strength = ? OR holding.status <> ?)`;

export function stoppedHolderBindings(): unknown[] {
	return [
		[...DEPOSITING_SUBJECTS],
		[...OPEN_SANCTIONS_CASE_STATUSES],
		SanctionsCaseStrength.STRONG,
		SanctionsCaseStatus.PENDING_REVIEW,
	];
}

export async function addressesDeniedForOthers(
	manager: EntityManager,
	organizationId: string
): Promise<Set<Address>> {
	const rows = await manager.execute<{ address: string }[]>(
		`SELECT DISTINCT subject.address
		 FROM sanctions_subject subject
		 WHERE subject."organizationId" = ?
		   AND subject.kind IN (?)
		   AND subject.address IS NOT NULL
		   AND EXISTS (${STOPPED_HOLDER_OF_ADDRESS_SQL})`,
		[organizationId, [...DEPOSITING_SUBJECTS], ...stoppedHolderBindings()]
	);
	return new Set(rows.map(({ address }) => getAddress(address)));
}

export async function organizationDepositingAddresses(
	manager: EntityManager,
	organizationId: string
): Promise<Address[]> {
	const subjects = await manager.find(
		SanctionsSubject,
		{
			organizationId,
			kind: { $in: [...DEPOSITING_SUBJECTS] },
			address: { $ne: null },
		},
		{ fields: ['address'] }
	);
	return [
		...new Set(
			subjects.flatMap(({ address }) => (address ? [getAddress(address)] : []))
		),
	];
}
