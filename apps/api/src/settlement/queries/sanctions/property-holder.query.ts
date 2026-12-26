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
import { SANCTIONS_ENFORCEMENT_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import {
	type BlockedPropertyStanding,
	NO_BLOCKED_PROPERTY_BATCHES,
	standingsByCase,
} from '../../utils/sanctions/blocked-property.util';
import {
	caseConfirmed,
	caseStopsService,
} from '../../utils/sanctions/sanctions-enforcement.util';
import { casesHoldingBlockReductions } from './sanctions-enforcement.query';

export interface PropertyHolder {
	readonly holder: SanctionsCase;
	readonly standing: BlockedPropertyStanding;
	readonly stopped: boolean;
	readonly confirmed: boolean;
}

export async function lockedSanctionsCases(
	manager: EntityManager,
	organizationId: string
): Promise<SanctionsCase[]> {
	await lockAdvisoryKey(
		manager,
		organizationId,
		SANCTIONS_ENFORCEMENT_LOCK_NAMESPACE
	);
	return manager.find(
		SanctionsCase,
		{ organizationId },
		{
			orderBy: { openedAt: 'asc', id: 'asc' },
			lockMode: LockMode.PESSIMISTIC_WRITE,
		}
	);
}

export async function propertyHolder(
	manager: EntityManager,
	organizationId: string
): Promise<PropertyHolder | null> {
	const cases = await lockedSanctionsCases(manager, organizationId);
	const caseIds = cases.map(({ id }) => id);
	const [batches, reduced] = await Promise.all([
		manager.find(BlockedPropertyBatch, { caseId: { $in: caseIds } }),
		casesHoldingBlockReductions(manager, caseIds),
	]);
	const standings = standingsByCase(batches);
	const standingOf = (found: SanctionsCase): BlockedPropertyStanding =>
		standings.get(found.id) ?? NO_BLOCKED_PROPERTY_BATCHES;
	const stopping = cases.filter(caseStopsService);
	const holder =
		cases.find(
			(found) =>
				standingOf(found).releasedAt === null &&
				(reduced.has(found.id) ||
					standings.has(found.id) ||
					BigInt(found.blockedPropertyMicroUsd) > 0n)
		) ?? stopping.at(0);
	return holder
		? {
				holder,
				standing: standingOf(holder),
				stopped: stopping.length > 0,
				confirmed: cases.some(caseConfirmed),
			}
		: null;
}

export function holdsBlockedEarnings(
	property: PropertyHolder | null
): property is PropertyHolder {
	return property?.confirmed === true && property.standing.releasedAt === null;
}
