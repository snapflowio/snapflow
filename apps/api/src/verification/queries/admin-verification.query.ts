/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { allConditions } from '../../common/utils/pagination/filter-conditions.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { uuidColumnsContaining } from '../../common/utils/pagination/uuid-search.util';
import type { Machine } from '../../machine/entities/machine.entity';
import type { ListAdminHostVerificationsQueryDto } from '../../marketplace/dto/host-verification.dto';
import type { HostProfile } from '../../marketplace/entities/host-profile.entity';
import { HostVerificationStatus } from '../../marketplace/enums/host-verification-status.enum';
import { ownerNameContaining } from '../../organization/utils/organization-search.util';
import type { ListAdminListingsQueryDto } from '../dto/admin-machine-tier.dto';
import type { ListBannedHardwareQueryDto } from '../dto/banned-hardware.dto';
import type { ListVerificationReviewsQueryDto } from '../dto/verification-review.dto';
import type { BannedHardware } from '../entities/banned-hardware.entity';
import type { VerificationReview } from '../entities/verification-review.entity';
import { AdminListingFlag } from '../enums/admin-listing-flag.enum';

const LISTING_SEARCH_COLUMNS = ['id', 'organizationId'] as const;
const REVIEW_SEARCH_COLUMNS = ['id', 'machineId', 'referenceId'] as const;
const BANNED_HARDWARE_ID_COLUMNS = [
	'machineId',
	'abuseCaseId',
	'verificationReviewId',
] as const;
const HOST_ID_COLUMNS = ['organizationId'] as const;

const LISTING_FLAG_FILTERS = {
	[AdminListingFlag.FINGERPRINT_CONFLICT]: { fingerprintConflict: true },
	[AdminListingFlag.RESTRICTED]: { restrictedAt: { $ne: null } },
	[AdminListingFlag.CLEAN]: { fingerprintConflict: false, restrictedAt: null },
} as const satisfies Record<AdminListingFlag, FilterQuery<Machine>>;

export function adminListingFilter(
	query: ListAdminListingsQueryDto
): FilterQuery<Machine> {
	const conditions: FilterQuery<Machine>[] = [];
	const search = query.query?.trim();
	if (search) {
		conditions.push(uuidColumnsContaining(LISTING_SEARCH_COLUMNS, search));
	}
	if (query.tiers?.length) {
		conditions.push({ tier: { $in: query.tiers } });
	}
	if (query.flags?.length) {
		conditions.push({
			$or: query.flags.map((flag) => LISTING_FLAG_FILTERS[flag]),
		});
	}
	return allConditions(conditions);
}

export function verificationReviewFilter(
	query: ListVerificationReviewsQueryDto
): FilterQuery<VerificationReview> {
	const conditions: FilterQuery<VerificationReview>[] = [];
	const search = query.query?.trim();
	if (search) {
		conditions.push(uuidColumnsContaining(REVIEW_SEARCH_COLUMNS, search));
	}
	if (query.state) {
		conditions.push({ state: query.state });
	}
	if (query.kinds?.length) {
		conditions.push({ kind: { $in: query.kinds } });
	}
	return allConditions(conditions);
}

export function bannedHardwareFilter(
	query: ListBannedHardwareQueryDto
): FilterQuery<BannedHardware> {
	const conditions: FilterQuery<BannedHardware>[] = [];
	const search = query.query?.trim();
	if (search) {
		const pattern = { $ilike: containsPattern(search) };
		conditions.push({
			$or: [
				...uuidColumnsContaining(BANNED_HARDWARE_ID_COLUMNS, search).$or,
				{ valueDigest: pattern },
				{ reason: pattern },
			],
		});
	}
	if (query.machineId) {
		conditions.push({ machineId: query.machineId });
	}
	if (query.kinds?.length) {
		conditions.push({ kind: { $in: query.kinds } });
	}
	return allConditions(conditions);
}

export function hostVerificationFilter(
	query: ListAdminHostVerificationsQueryDto
): FilterQuery<HostProfile> {
	const conditions: FilterQuery<HostProfile>[] = [
		{
			verificationStatus: query.status ?? { $ne: HostVerificationStatus.NONE },
		},
	];
	const search = query.query?.trim();
	if (search) {
		conditions.push({
			$or: [
				...uuidColumnsContaining(HOST_ID_COLUMNS, search).$or,
				ownerNameContaining(search),
				{ displayName: { $ilike: containsPattern(search) } },
			],
		});
	}
	return allConditions(conditions);
}
