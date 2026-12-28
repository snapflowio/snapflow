/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EventSubscriber, TransactionEventArgs } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { applyTransactionStatementBudget } from '../queries/statement-budget.query';
import { scopedStatementBudgetMilliseconds } from '../utils/statement-budget.util';

@Injectable()
export class StatementBudgetSubscriber implements EventSubscriber {
	constructor(entityManager: EntityManager) {
		entityManager.getEventManager().registerSubscriber(this);
	}

	async afterTransactionStart({
		em,
		transaction,
	}: TransactionEventArgs): Promise<void> {
		const budget = scopedStatementBudgetMilliseconds();
		if (budget === undefined || !transaction || transaction.savepointName) {
			return;
		}
		await applyTransactionStatementBudget(em, transaction, budget);
	}
}
