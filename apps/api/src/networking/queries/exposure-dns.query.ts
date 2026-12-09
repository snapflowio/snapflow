/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder, raw } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ACTIVE_BACKEND_STATES } from '../constants/exposure.constants';
import { NETWORKING_RECONCILIATION } from '../constants/networking.constants';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { NETWORK_PROTOCOL } from '../enums/network-protocol.enum';

const DELETING_EXPOSURES_WITH_DNS_SQL = `SELECT exposure.id
	FROM "sandbox_exposure" exposure
	WHERE exposure.protocol = ?
		AND exposure."desiredState" = ?
		AND exposure."managedDnsDeletedAt" IS NULL
		AND (exposure."dnsRetryAt" IS NULL OR exposure."dnsRetryAt" <= ?)
		AND NOT EXISTS (
			SELECT 1 FROM "sandbox_exposure_backend" backend
			WHERE backend."exposureId" = exposure.id
				AND backend.state = ANY(ARRAY[?]::varchar[])
		)
	ORDER BY COALESCE(exposure."dnsRetryAt", exposure."deletionRequestedAt") ASC
	LIMIT ?`;

export function dnsRetryDue(now: Date) {
	return { $or: [{ dnsRetryAt: null }, { dnsRetryAt: { $lte: now } }] };
}

export function dnsRetryOrder() {
	return {
		[raw(
			(alias: string) => `COALESCE(${alias}."dnsRetryAt", ${alias}."createdAt")`
		)]: QueryOrder.ASC,
	};
}

export async function deletingExposureIdsWithDns(
	manager: EntityManager,
	now: Date
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		DELETING_EXPOSURES_WITH_DNS_SQL,
		[
			NETWORK_PROTOCOL.HTTP,
			EXPOSURE_DESIRED_STATE.DELETING,
			now,
			[...ACTIVE_BACKEND_STATES],
			NETWORKING_RECONCILIATION.claimBatchSize,
		]
	);
	return rows.map(({ id }) => id);
}
