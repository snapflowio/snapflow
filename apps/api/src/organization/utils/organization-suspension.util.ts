/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CONTRACT_END_SUPERSEDED_KINDS } from '../constants/organization-suspension.constants';
import type { Organization } from '../entities/organization.entity';
import { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';

export function isSuspensionActive(
	organization: Pick<Organization, 'suspended' | 'suspendedUntil'>,
	now: Date = new Date()
): boolean {
	return (
		organization.suspended &&
		(organization.suspendedUntil === null || organization.suspendedUntil > now)
	);
}

export function activeSuspensionFilter(now: Date) {
	return {
		suspended: true,
		$or: [{ suspendedUntil: null }, { suspendedUntil: { $gt: now } }],
	};
}

export function inactiveSuspensionFilter(now: Date) {
	return { $or: [{ suspended: false }, { suspendedUntil: { $lte: now } }] };
}

export function suspendedOnlyFor(
	active: readonly OrganizationSuspensionKind[],
	allowed: readonly OrganizationSuspensionKind[]
): boolean {
	const ended = OrganizationSuspensionKind.CONTRACT_ENDED;
	const tolerated = new Set<OrganizationSuspensionKind>([
		...allowed,
		...(allowed.includes(ended) && active.includes(ended)
			? CONTRACT_END_SUPERSEDED_KINDS
			: []),
	]);
	return active.length > 0 && active.every((kind) => tolerated.has(kind));
}
