/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { NETWORKING_RECONCILIATION } from '../constants/networking.constants';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';

const ADDRESSES_AWAITING_DNS_SQL = `SELECT address.id, address.label, address."dnsAttempt", serving."publicHost" AS "targetHost"
	FROM "deployment_address" address
	JOIN "sandbox_exposure" exposure ON exposure.id = address."exposureId"
	JOIN LATERAL (
		SELECT backend."publicHost"
		FROM "sandbox_exposure_backend" backend
		WHERE backend."exposureId" = address."exposureId"
			AND backend.state = ?
		ORDER BY backend."activatedAt" DESC NULLS LAST, backend.id DESC
		LIMIT 1
	) serving ON true
	WHERE exposure."desiredState" = ?
		AND (address."dnsActivatedAt" IS NULL OR address."dnsTargetHost" IS DISTINCT FROM serving."publicHost")
		AND (address."dnsRetryAt" IS NULL OR address."dnsRetryAt" <= ?)
	ORDER BY COALESCE(address."dnsRetryAt", address."createdAt") ASC, address.id ASC
	LIMIT ?`;

const RETIRED_ADDRESSES_SQL = `SELECT address.id, address.label, address."dnsAttempt", address."exposureId"
	FROM "deployment_address" address
	JOIN "sandbox_exposure" exposure ON exposure.id = address."exposureId"
	WHERE exposure."desiredState" = ANY(ARRAY[?]::varchar[])
		AND (address."dnsRetryAt" IS NULL OR address."dnsRetryAt" <= ?)
	ORDER BY COALESCE(address."dnsRetryAt", address."createdAt") ASC, address.id ASC
	LIMIT ?`;

type AddressRow = Readonly<{ id: string; label: string; dnsAttempt: number }>;

export type AddressAwaitingDns = AddressRow & Readonly<{ targetHost: string }>;

export type RetiredAddress = AddressRow & Readonly<{ exposureId: string }>;

export function findAddressesAwaitingDns(
	manager: EntityManager,
	now: Date
): Promise<AddressAwaitingDns[]> {
	return manager.execute<AddressAwaitingDns[]>(ADDRESSES_AWAITING_DNS_SQL, [
		EXPOSURE_BACKEND_STATE.ACTIVE,
		EXPOSURE_DESIRED_STATE.ACTIVE,
		now,
		NETWORKING_RECONCILIATION.claimBatchSize,
	]);
}

export function findRetiredAddresses(
	manager: EntityManager,
	now: Date
): Promise<RetiredAddress[]> {
	return manager.execute<RetiredAddress[]>(RETIRED_ADDRESSES_SQL, [
		[EXPOSURE_DESIRED_STATE.DELETING, EXPOSURE_DESIRED_STATE.DELETED],
		now,
		NETWORKING_RECONCILIATION.claimBatchSize,
	]);
}
