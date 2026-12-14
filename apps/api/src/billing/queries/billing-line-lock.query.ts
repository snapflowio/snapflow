/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { BillingLineItem } from '../entities/billing-line-item.entity';

const LOCKED_EVIDENCE_STATUS_SQL = `
	SELECT line."evidenceStatus" FROM billing_line_item line
	WHERE line.id = ?
	FOR UPDATE`;

export async function lockedEvidenceStatus(
	manager: EntityManager,
	lineItemId: BillingLineItem['id']
): Promise<BillingLineItem['evidenceStatus']> {
	const [row] = await manager.execute<
		Pick<BillingLineItem, 'evidenceStatus'>[]
	>(LOCKED_EVIDENCE_STATUS_SQL, [lineItemId]);
	if (!row) throw new Error(`Billing line ${lineItemId} does not exist`);
	return row.evidenceStatus;
}
