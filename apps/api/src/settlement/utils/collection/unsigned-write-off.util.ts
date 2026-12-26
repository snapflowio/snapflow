/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { UncollectedWriteOffReason } from '../../enums/collection/uncollected-write-off-reason.enum';

export interface UnsignedStanding {
	organizationDeleted: boolean;
	sanctioned: boolean;
	suspended: boolean;
	unsignedSince: Date;
}

export interface UnsignedWriteOffClock {
	frozen: boolean;
	agedBefore: Date;
}

export function unsignedWriteOffReason(
	standing: UnsignedStanding,
	clock: UnsignedWriteOffClock
): UncollectedWriteOffReason | null {
	if (standing.organizationDeleted) {
		return UncollectedWriteOffReason.ORGANIZATION_DELETED;
	}
	if (standing.sanctioned) return UncollectedWriteOffReason.SANCTIONS;
	if (clock.frozen || standing.suspended) return null;
	return standing.unsignedSince <= clock.agedBefore
		? UncollectedWriteOffReason.UNSIGNED_AGED
		: null;
}
