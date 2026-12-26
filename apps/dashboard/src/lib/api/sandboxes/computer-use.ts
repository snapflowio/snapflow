/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	getComputerUseStatus,
	startComputerUse,
} from '@snapflow/toolbox-api-client';
import { mutationOptions, queryOptions } from '@tanstack/svelte-query';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import {
	type ToolboxClient,
	withRenewedAccess,
} from '#lib/api/workloads/toolbox.ts';

export const COMPUTER_USE_ACTIVE_STATUS = 'active';
export const COMPUTER_USE_UNAVAILABLE_CODE = 'COMPUTER_USE_UNAVAILABLE';
const COMPUTER_USE_STATUS_QUERY_SCOPE = 'computer-use-status';
const TOOLBOX_DISCONNECTED_MESSAGE = 'Sandbox toolbox is not connected.';

function connectedToolbox(toolbox: ToolboxClient | null): ToolboxClient {
	if (!toolbox) throw new SnapflowError(TOOLBOX_DISCONNECTED_MESSAGE);
	return toolbox;
}

export function computerUseStatusQueryOptions(
	toolbox: ToolboxClient | null,
	sandboxId: string
) {
	return queryOptions({
		queryKey: [COMPUTER_USE_STATUS_QUERY_SCOPE, sandboxId] as const,
		queryFn: async ({ signal }) => {
			const { client } = connectedToolbox(toolbox);
			return (await getComputerUseStatus({ client, signal })).data.status;
		},
		retry: false,
		staleTime: 0,
	});
}

export function startComputerUseMutationOptions(toolbox: ToolboxClient | null) {
	return mutationOptions({
		mutationFn: () => {
			const connected = connectedToolbox(toolbox);
			return withRenewedAccess(connected, () =>
				startComputerUse({ client: connected.client })
			);
		},
		meta: { failure: 'Failed to start sandbox desktop' },
	});
}
