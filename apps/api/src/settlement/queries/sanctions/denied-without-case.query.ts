/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import { OPEN_SANCTIONS_CASE_STATUSES } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import { RELEASABLE_SANCTIONS_CASE_STATUSES } from '../../utils/sanctions/sanctions-enforcement.util';
import {
	DEPOSITING_SUBJECTS,
	STOPPED_HOLDER_OF_ADDRESS_SQL,
	stoppedHolderBindings,
} from './depositing-addresses.query';

export interface DeniedWithoutCase {
	organizationId: string;
	addresses: Address[];
	closedCaseId: string | null;
}

export function organizationsDeniedWithoutCase(
	manager: EntityManager,
	escrow: EscrowIdentity
): Promise<DeniedWithoutCase[]> {
	return manager.execute<DeniedWithoutCase[]>(
		`SELECT subject."organizationId",
		        array_agg(DISTINCT account.address ORDER BY account.address) AS addresses,
		        (SELECT closed.id
		         FROM sanctions_case closed
		         WHERE closed."organizationId" = subject."organizationId"
		           AND closed.status IN (?)
		         ORDER BY closed."decidedAt" DESC NULLS LAST, closed.id
		         LIMIT 1) AS "closedCaseId"
		 FROM escrow_account account
		 JOIN sanctions_subject subject
		   ON subject.address = lower(account.address)
		  AND subject.kind IN (?)
		  AND subject."organizationId" IS NOT NULL
		 WHERE account."chainId" = ? AND account."contractAddress" = ?
		   AND account."depositDeniedAt" IS NOT NULL
		   AND NOT EXISTS (
		     SELECT 1 FROM sanctions_case stopping
		     WHERE stopping."organizationId" = subject."organizationId"
		       AND stopping.status IN (?)
		       AND (stopping.strength = ? OR stopping.status <> ?)
		   )
		   AND NOT EXISTS (${STOPPED_HOLDER_OF_ADDRESS_SQL})
		 GROUP BY subject."organizationId"
		 ORDER BY subject."organizationId"`,
		[
			[...RELEASABLE_SANCTIONS_CASE_STATUSES],
			[...DEPOSITING_SUBJECTS],
			escrow.chainId,
			escrow.contractAddress,
			[...OPEN_SANCTIONS_CASE_STATUSES],
			SanctionsCaseStrength.STRONG,
			SanctionsCaseStatus.PENDING_REVIEW,
			...stoppedHolderBindings(),
		]
	);
}
