/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { SANCTIONS_REJECTION_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { addSeconds } from '../../../common/utils/time.util';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	OFAC_LEGAL_AUTHORITY,
	SANCTIONS_REJECTION_REPEAT_SECONDS,
} from '../../constants/sanctions.constants';
import { SanctionsRejection } from '../../entities/sanctions/sanctions-rejection.entity';
import { openCaseIdFor } from '../../queries/sanctions/open-sanctions-case.query';

const REPEAT_KEY_SEPARATOR = ':';

export type RejectedRequest = Pick<
	SanctionsRejection,
	'kind' | 'party' | 'propertyDescription'
> & {
	organizationId: string | null;
	valueMicroUsd?: string;
};

@Injectable()
export class SanctionsRejectionService {
	constructor(private readonly entityManager: EntityManager) {}

	record(rejection: RejectedRequest): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const { kind, party } = rejection;
			const valueMicroUsd = rejection.valueMicroUsd ?? ZERO_MICRO_USD;
			const caseId = rejection.organizationId
				? await openCaseIdFor(manager, rejection.organizationId)
				: null;
			await lockAdvisoryKey(
				manager,
				[caseId, kind, party, valueMicroUsd].join(REPEAT_KEY_SEPARATOR),
				SANCTIONS_REJECTION_LOCK_NAMESPACE
			);
			const repeatedSince = addSeconds(
				await databaseNow(manager),
				-SANCTIONS_REJECTION_REPEAT_SECONDS
			);
			const repeats = await manager.count(SanctionsRejection, {
				caseId,
				kind,
				party,
				valueMicroUsd,
				$or: [{ reportId: null }, { rejectedAt: { $gt: repeatedSince } }],
			});
			if (repeats > 0) return;
			manager.create(SanctionsRejection, {
				id: randomUUID(),
				caseId,
				kind,
				party,
				propertyDescription: rejection.propertyDescription,
				valueMicroUsd,
				legalAuthority: OFAC_LEGAL_AUTHORITY.REJECTED,
				reportId: null,
			});
		});
	}
}
