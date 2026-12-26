/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';
import {
	NULLS_LAST_QUERY_ORDERS,
	QUERY_ORDERS,
} from '../../common/constants/sort.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { HostProfileErrorCode } from '../../marketplace/constants/host-profile.constants';
import {
	type AdminHostVerificationDto,
	type AdminHostVerificationPageDto,
	type DecideHostVerificationDto,
	type ListAdminHostVerificationsQueryDto,
	toAdminHostVerificationDto,
} from '../../marketplace/dto/host-verification.dto';
import { HostProfile } from '../../marketplace/entities/host-profile.entity';
import { HostVerificationSortField } from '../../marketplace/enums/host-verification-sort-field.enum';
import { HostVerificationStatus } from '../../marketplace/enums/host-verification-status.enum';
import { verificationExpiry } from '../../marketplace/utils/host-verification.util';
import { Organization } from '../../organization/entities/organization.entity';
import { hostVerificationFilter } from '../queries/admin-verification.query';

const SORT_PROPERTIES = {
	[HostVerificationSortField.UPDATED_AT]: 'updatedAt',
	[HostVerificationSortField.REQUESTED_AT]: 'verificationRequestedAt',
	[HostVerificationSortField.EXPIRES_AT]: 'verificationExpiresAt',
} as const satisfies Record<HostVerificationSortField, keyof HostProfile>;

@Injectable()
export class HostVerificationReviewService {
	constructor(private readonly entityManager: EntityManager) {}

	async list(
		query: ListAdminHostVerificationsQueryDto
	): Promise<AdminHostVerificationPageDto> {
		const manager = this.entityManager.fork();
		const page = await findCursorPage(manager, HostProfile, {
			where: hostVerificationFilter(query),
			orderBy: {
				[SORT_PROPERTIES[query.sort]]: NULLS_LAST_QUERY_ORDERS[query.order],
				organizationId: QUERY_ORDERS[query.order],
			},
			limit: query.limit,
			cursor: query.cursor,
		});
		const names = await this.organizationNames(
			manager,
			page.items.map(({ organizationId }) => organizationId)
		);
		return {
			...page,
			items: page.items.map((profile) =>
				toAdminHostVerificationDto(
					profile,
					names.get(profile.organizationId) ?? profile.organizationId
				)
			),
		};
	}

	decide(
		organizationId: string,
		input: DecideHostVerificationDto,
		adminUserId: string
	): Promise<AdminHostVerificationDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const profile = await manager.findOne(
				HostProfile,
				{ organizationId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!profile) {
				throw new NotFoundException(
					apiError(
						HostProfileErrorCode.HOST_NOT_FOUND,
						'The host has no profile. Ask the host to request verification from its host settings.'
					)
				);
			}
			const organization = await manager.findOneOrFail(
				Organization,
				{ id: organizationId },
				{ fields: ['name'] }
			);
			const now = await databaseNow(manager);
			profile.verificationStatus = input.status;
			profile.verifiedBy = adminUserId;
			profile.verificationNote = input.note;
			profile.updatedAt = now;
			if (input.status === HostVerificationStatus.VERIFIED) {
				const kind = input.kind ?? profile.verificationKind;
				if (!kind) {
					throw new BadRequestException(
						apiError(
							HostProfileErrorCode.VERIFICATION_KIND_REQUIRED,
							'Choose what was verified: the business, or the business and its datacenter.'
						)
					);
				}
				const hostName = profile.displayName ?? organization.name;
				if (hostName !== input.hostName) {
					throw new ConflictException(
						apiError(
							HostProfileErrorCode.VERIFICATION_NAME_CHANGED,
							'The host changed its name after you opened the list. Reload the list and check the new name.'
						)
					);
				}
				profile.displayName = hostName.slice(
					0,
					HOST_PROFILE_LIMITS.DISPLAY_NAME_MAX_LENGTH
				);
				profile.verificationKind = kind;
				profile.verifiedAt = now;
				profile.verificationExpiresAt = verificationExpiry(now);
			} else {
				profile.verifiedAt = null;
				profile.verificationExpiresAt = null;
			}
			return toAdminHostVerificationDto(profile, organization.name);
		});
	}

	private async organizationNames(
		manager: EntityManager,
		organizationIds: readonly string[]
	): Promise<Map<string, string>> {
		const organizations = await manager.find(
			Organization,
			{ id: { $in: [...organizationIds] } },
			{ fields: ['id', 'name'] }
		);
		return new Map(organizations.map(({ id, name }) => [id, name]));
	}
}
