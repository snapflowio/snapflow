/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Logger } from '@nestjs/common';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';

interface ReconcileCursor {
	id: string;
	nextReconcileAt: Date;
}

interface DueReconciliation {
	subject: string;
	logger: Logger;
	batchSize: number;
	page(after: ReconcileCursor | null): Promise<ReconcileCursor[]>;
	reconcile(id: string): Promise<void>;
	defer(id: string): Promise<void>;
}

export function dueAfter(observedAt: Date, after: ReconcileCursor | null) {
	return {
		nextReconcileAt: { $lte: observedAt },
		...(after && {
			$or: [
				{ nextReconcileAt: { $gt: after.nextReconcileAt } },
				{ nextReconcileAt: after.nextReconcileAt, id: { $gt: after.id } },
			],
		}),
	};
}

export async function reconcileDue({
	subject,
	logger,
	batchSize,
	page,
	reconcile,
	defer,
}: DueReconciliation): Promise<void> {
	for await (const { id } of keysetRows({
		limit: batchSize,
		load: page,
		keyOf: (due) => due,
	})) {
		try {
			await reconcile(id);
		} catch (error) {
			logger.error(`Failed to reconcile ${subject} ${id}`, error);
			try {
				await defer(id);
			} catch (deferError) {
				logger.error(`Failed to defer ${subject} ${id}`, deferError);
			}
		}
	}
}
