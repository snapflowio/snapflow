/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createSanctionsAppealMutation,
	getSanctionsAccountCheckOptions,
	getSanctionsAccountCheckQueryKey,
	listSanctionsAppealsOptions,
	listSanctionsAppealsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';

export function sanctionsAccountCheckQueryOptions() {
	return getSanctionsAccountCheckOptions();
}

export function sanctionsAppealsQueryOptions() {
	return listSanctionsAppealsOptions();
}

export function createSanctionsAppealMutationOptions() {
	return mutationOptions({
		...createSanctionsAppealMutation(),
		meta: {
			success: 'Request sent',
			failure: 'Failed to send the request',
			invalidates: [
				listSanctionsAppealsQueryKey(),
				getSanctionsAccountCheckQueryKey(),
			],
		},
	});
}
