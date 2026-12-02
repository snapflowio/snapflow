/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager, Transaction } from '@mikro-orm/core';
import { STATEMENT_TIMEOUT_SETTING } from '../constants/query-cancellation.constants';

const TRANSACTION_LOCAL_SETTING = true;

export async function applyTransactionStatementBudget(
	manager: EntityManager,
	transaction: Transaction,
	budgetMilliseconds: number
): Promise<void> {
	await manager
		.getConnection()
		.execute(
			'SELECT set_config(?, ?, ?)',
			[
				STATEMENT_TIMEOUT_SETTING,
				String(budgetMilliseconds),
				TRANSACTION_LOCAL_SETTING,
			],
			'run',
			transaction
		);
}
