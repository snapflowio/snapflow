/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	AccountDeletionBlockers,
	OrganizationDeletionBlockers,
} from '@snapflow/api-client';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import { deletionSteps } from './deletion-blockers.ts';

const DELETION_BLOCKED_REASON = 'Resolve the steps above first';

export class DeletionCheck {
	steps = $state.raw<readonly string[]>([]);
	loading = $state(true);
	error = $state.raw<string | null>(null);

	constructor(
		blockers: Promise<OrganizationDeletionBlockers | AccountDeletionBlockers>
	) {
		void blockers
			.then(
				(loaded) => {
					this.steps = deletionSteps(loaded);
				},
				(error: unknown) => {
					this.error = userErrorMessage(error);
				}
			)
			.finally(() => {
				this.loading = false;
			});
	}

	get blockedReason(): string | null {
		const blocked =
			this.loading || this.error !== null || this.steps.length > 0;
		return blocked ? DELETION_BLOCKED_REASON : null;
	}
}
