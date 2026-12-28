/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	getSandboxBuildLogsOptions,
	getSandboxBuildLogsQueryKey,
	getSandboxLogsOptions,
	getSandboxLogsQueryKey,
	getSnapshotBuildLogsOptions,
	getSnapshotBuildLogsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { LOG_TAIL } from '@snapflow/schemas/log/constants/log.constants';
import type { LogQuery } from '@snapflow/schemas/log/schemas/log-query.schema';
import {
	keepPreviousData,
	queryOptions,
	type StaleTime,
} from '@tanstack/svelte-query';

const BUILD_LOG_REFRESH_INTERVAL_MILLISECONDS = 3_000;
const PAUSED_LOG_STALE_TIME: StaleTime = 'static';

function buildLogRefresh(building: boolean) {
	return {
		refetchInterval: building && BUILD_LOG_REFRESH_INTERVAL_MILLISECONDS,
	};
}

export function pausedLogRefresh(following: boolean): {
	staleTime?: StaleTime;
} {
	return following ? {} : { staleTime: PAUSED_LOG_STALE_TIME };
}

export function sandboxLogsQueryKey(sandboxId: string) {
	return getSandboxLogsQueryKey({ path: { sandboxIdOrName: sandboxId } });
}

export function sandboxBuildLogsQueryKey(sandboxId: string) {
	return getSandboxBuildLogsQueryKey({ path: { sandboxIdOrName: sandboxId } });
}

export function snapshotBuildLogsQueryKey(snapshotId: string) {
	return getSnapshotBuildLogsQueryKey({ path: { id: snapshotId } });
}

export function sandboxLogsQueryOptions(
	sandboxId: string,
	query: LogQuery,
	following: boolean
) {
	return queryOptions({
		...getSandboxLogsOptions({
			path: { sandboxIdOrName: sandboxId },
			query,
		}),
		placeholderData: keepPreviousData,
		...pausedLogRefresh(following),
	});
}

export function sandboxBuildLogsQueryOptions(
	sandboxId: string,
	building: boolean
) {
	return queryOptions({
		...getSandboxBuildLogsOptions({
			path: { sandboxIdOrName: sandboxId },
			query: { tail: LOG_TAIL.MAXIMUM },
		}),
		...buildLogRefresh(building),
	});
}

export function snapshotBuildLogsQueryOptions(
	snapshotId: string,
	building: boolean
) {
	return queryOptions({
		...getSnapshotBuildLogsOptions({
			path: { id: snapshotId },
			query: { tail: LOG_TAIL.MAXIMUM },
		}),
		...buildLogRefresh(building),
	});
}
