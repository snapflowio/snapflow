/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { CustomDomain } from '../../networking/entities/custom-domain.entity';
import { CUSTOM_DOMAIN_STATE } from '../../networking/enums/custom-domain-state.enum';

const DUE_CUSTOM_DOMAINS_SQL = `SELECT id, "desiredGeneration"
	FROM sandbox_custom_domain
	WHERE state IN (?, ?)
	   OR (state = ?
	       AND ("lastSynchronizedAt" IS NULL OR "lastSynchronizedAt" < ?))
	   OR (state IN (?, ?)
	       AND ("lastSynchronizedAt" IS NULL OR "lastSynchronizedAt" < ?))
	ORDER BY COALESCE("lastSynchronizedAt", "updatedAt") ASC, id ASC
	LIMIT ?`;

export async function dueCustomDomains(
	manager: EntityManager,
	params: Readonly<{
		validatingBefore: Date;
		refreshBefore: Date;
		limit: number;
	}>
): Promise<Pick<CustomDomain, 'id' | 'desiredGeneration'>[]> {
	return manager.execute<Pick<CustomDomain, 'id' | 'desiredGeneration'>[]>(
		DUE_CUSTOM_DOMAINS_SQL,
		[
			CUSTOM_DOMAIN_STATE.PENDING,
			CUSTOM_DOMAIN_STATE.DELETING,
			CUSTOM_DOMAIN_STATE.VALIDATING,
			params.validatingBefore,
			CUSTOM_DOMAIN_STATE.ACTIVE,
			CUSTOM_DOMAIN_STATE.FAILED,
			params.refreshBefore,
			params.limit,
		]
	);
}
