/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { DOMAIN_VERIFIER } from '../constants/domain.constants';

const DUE_DOMAINS_SQL = `SELECT id
	FROM domain
	WHERE "certificateType" = ?
	  AND ("lastSynchronizedAt" IS NULL
	    OR "lastSynchronizedAt" < now() - GREATEST(
	      CASE WHEN "verificationState" IN (?, ?) THEN ?::float8 ELSE ?::float8 END * interval '1 millisecond',
	      LEAST(? * interval '1 millisecond', (now() - "verificationStartedAt") / ?)
	    ))
	ORDER BY "lastSynchronizedAt" ASC NULLS FIRST, id ASC
	LIMIT ?`;

export async function dueDomainIds(manager: EntityManager): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(DUE_DOMAINS_SQL, [
		DomainCertificateType.CUSTOM_HOSTNAME,
		DomainVerificationState.PENDING,
		DomainVerificationState.VALIDATING,
		DOMAIN_VERIFIER.validatingRefreshMilliseconds,
		DOMAIN_VERIFIER.refreshMilliseconds,
		DOMAIN_VERIFIER.maximumRefreshMilliseconds,
		DOMAIN_VERIFIER.refreshesPerAge,
		DOMAIN_VERIFIER.batchSize,
	]);
	return rows.map(({ id }) => id);
}
