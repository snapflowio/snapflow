/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { VerificationReviewKind } from '../enums/verification-review-kind.enum';

const INSERT_VERIFICATION_REVIEW_SQL = `INSERT INTO verification_review ("machineId", kind, "referenceId")
	VALUES (?, ?, ?)
	ON CONFLICT ("machineId", kind, "referenceId") DO NOTHING`;

export async function insertVerificationReview(
	manager: EntityManager,
	machineId: string,
	kind: VerificationReviewKind,
	referenceId: string
): Promise<void> {
	await manager.execute(INSERT_VERIFICATION_REVIEW_SQL, [
		machineId,
		kind,
		referenceId,
	]);
}
