/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import {
	OPEN_SANCTIONS_CASE_STATUSES,
	SanctionsCase,
} from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';

export function serviceStoppingCases(
	manager: EntityManager,
	organizationIds?: readonly string[]
): Promise<SanctionsCase[]> {
	return manager.find(
		SanctionsCase,
		{
			status: { $in: [...OPEN_SANCTIONS_CASE_STATUSES] },
			organizationId: organizationIds
				? { $in: [...organizationIds] }
				: { $ne: null },
			$or: [
				{ strength: SanctionsCaseStrength.STRONG },
				{ status: { $ne: SanctionsCaseStatus.PENDING_REVIEW } },
			],
		},
		{ orderBy: { openedAt: 'asc', id: 'asc' } }
	);
}

export interface ServiceStoppedOrganizations {
	stopped: Set<string>;
	confirmed: Set<string>;
}

function organizationsOf(cases: readonly SanctionsCase[]): Set<string> {
	return new Set(cases.flatMap(({ organizationId }) => organizationId ?? []));
}

export async function serviceStoppedOrganizations(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<ServiceStoppedOrganizations> {
	const cases =
		organizationIds.length === 0
			? []
			: await serviceStoppingCases(manager, organizationIds);
	return {
		stopped: organizationsOf(cases),
		confirmed: organizationsOf(
			cases.filter(({ status }) => status === SanctionsCaseStatus.CONFIRMED)
		),
	};
}

export async function organizationsWithServiceStopped(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Set<string>> {
	const { stopped } = await serviceStoppedOrganizations(
		manager,
		organizationIds
	);
	return stopped;
}

export async function hasServiceStopped(
	manager: EntityManager,
	organizationId: string
): Promise<boolean> {
	const stopped = await organizationsWithServiceStopped(manager, [
		organizationId,
	]);
	return stopped.has(organizationId);
}

export async function confirmedCaseSince(
	manager: EntityManager,
	organizationId: string
): Promise<Date | null> {
	const [confirmed] = await manager.find(
		SanctionsCase,
		{ organizationId, status: SanctionsCaseStatus.CONFIRMED },
		{
			fields: ['decidedAt', 'openedAt'],
			orderBy: { decidedAt: 'asc', id: 'asc' },
			limit: 1,
		}
	);
	return confirmed ? (confirmed.decidedAt ?? confirmed.openedAt) : null;
}

export interface ConfirmedCase {
	id: string;
	since: Date;
}

export async function lockedConfirmedCase(
	manager: EntityManager,
	organizationId: string
): Promise<ConfirmedCase | null> {
	const [confirmed] = await manager.find(
		SanctionsCase,
		{ organizationId, status: SanctionsCaseStatus.CONFIRMED },
		{
			orderBy: { decidedAt: 'asc', id: 'asc' },
			lockMode: LockMode.PESSIMISTIC_READ,
		}
	);
	return confirmed
		? {
				id: confirmed.id,
				since: confirmed.decidedAt ?? confirmed.openedAt,
			}
		: null;
}
