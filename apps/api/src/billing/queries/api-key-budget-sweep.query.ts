/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import type { ApiKeyBudget } from '../entities/api-key-budget.entity';

const RUNNING_LIMITED_BUDGETS_SQL = `
	SELECT budget."apiKeyId" FROM api_key_budget budget
	WHERE budget."computeSpendLimitMicroUsd" IS NOT NULL
	  AND (?::uuid IS NULL OR budget."apiKeyId" > ?::uuid)
	  AND EXISTS (
		SELECT 1 FROM sandbox
		WHERE sandbox."apiKeyId" = budget."apiKeyId"
		  AND sandbox.pending = false
		  AND sandbox.state = ?
		  AND sandbox."desiredState" = ?)
	ORDER BY budget."apiKeyId" ASC
	LIMIT ?`;

export async function runningLimitedBudgetKeys(
	manager: EntityManager,
	after: ApiKeyBudget['apiKeyId'] | null,
	limit: number
): Promise<ApiKeyBudget['apiKeyId'][]> {
	const rows = await manager.execute<Pick<ApiKeyBudget, 'apiKeyId'>[]>(
		RUNNING_LIMITED_BUDGETS_SQL,
		[after, after, SandboxState.STARTED, SandboxDesiredState.STARTED, limit]
	);
	return rows.map(({ apiKeyId }) => apiKeyId);
}
