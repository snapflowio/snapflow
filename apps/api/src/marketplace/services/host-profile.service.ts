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
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { SanctionsSubjectService } from '../../settlement/services/sanctions/sanctions-subject.service';
import { hostProfileObservation } from '../../settlement/utils/sanctions/sanctions-observation.util';
import { HostProfileErrorCode } from '../constants/host-profile.constants';
import type {
	HostProfileDto,
	UpdateHostProfileDto,
} from '../dto/host-profile.dto';
import {
	type HostVerificationDto,
	NO_HOST_VERIFICATION,
	type RequestHostVerificationDto,
	toHostVerificationDto,
} from '../dto/host-verification.dto';
import { HostProfile } from '../entities/host-profile.entity';
import { HostVerificationStatus } from '../enums/host-verification-status.enum';
import {
	type HostProfileRow,
	type HostStatsRow,
	hostProfileQuery,
	hostStatsQuery,
	listingHostQuery,
} from '../queries/host-profile.query';
import {
	isVerificationCurrent,
	verificationRequestBlocker,
} from '../utils/host-verification.util';
import { hostStats } from '../utils/listings/host-stats.util';

interface ListingHostRow {
	organization_id: string;
}

function hostNotFound(): NotFoundException {
	return new NotFoundException({
		code: HostProfileErrorCode.HOST_NOT_FOUND,
		message: 'Host not found',
	});
}

@Injectable()
export class HostProfileService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sanctionsSubjects: SanctionsSubjectService
	) {}

	async get(organizationId: string): Promise<HostProfileDto> {
		const manager = this.entityManager.fork();
		const profile = hostProfileQuery(organizationId);
		const stats = hostStatsQuery(organizationId);
		const [[row], [statsRow]] = await Promise.all([
			manager.execute<HostProfileRow[]>(profile.sql, profile.bindings),
			manager.execute<HostStatsRow[]>(stats.sql, stats.bindings),
		]);
		if (!row) throw hostNotFound();
		return {
			displayName: row.display_name,
			description: row.description,
			verified: row.verified,
			stats: hostStats(statsRow),
		};
	}

	async update(
		organizationId: string,
		input: UpdateHostProfileDto
	): Promise<HostProfileDto> {
		await this.entityManager.fork().transactional(async (manager) => {
			const profile = await this.lockedProfile(manager, organizationId);
			const now = await databaseNow(manager);
			if (
				profile.displayName !== input.displayName &&
				isVerificationCurrent(profile, now)
			) {
				profile.verificationStatus = HostVerificationStatus.PENDING;
				profile.verificationRequestedAt = now;
				profile.verifiedAt = null;
				profile.verificationExpiresAt = null;
				profile.verifiedBy = null;
				profile.verificationNote = null;
			}
			profile.displayName = input.displayName;
			profile.description = input.description || null;
			profile.updatedAt = now;
			await manager.flush();
			await this.sanctionsSubjects.observeIn(
				manager,
				hostProfileObservation(profile)
			);
		});
		return this.get(organizationId);
	}

	async forListing(
		machineId: string,
		customerOrganizationId: string
	): Promise<HostProfileDto> {
		const query = listingHostQuery(machineId, customerOrganizationId);
		const [row] = await this.entityManager
			.fork()
			.execute<ListingHostRow[]>(query.sql, query.bindings);
		if (!row) throw hostNotFound();
		return this.get(row.organization_id);
	}

	async verification(organizationId: string): Promise<HostVerificationDto> {
		const profile = await this.entityManager
			.fork()
			.findOne(HostProfile, { organizationId });
		return profile ? toHostVerificationDto(profile) : NO_HOST_VERIFICATION;
	}

	requestVerification(
		organizationId: string,
		input: RequestHostVerificationDto
	): Promise<HostVerificationDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const profile = await this.lockedProfile(manager, organizationId);
			const now = await databaseNow(manager);
			const blocker = verificationRequestBlocker(profile, now);
			if (blocker) {
				throw new ConflictException(apiError(blocker.code, blocker.message));
			}
			profile.verificationStatus = HostVerificationStatus.PENDING;
			profile.verificationKind = input.kind;
			profile.verificationRequestedAt = now;
			profile.verificationNote = null;
			profile.updatedAt = now;
			return toHostVerificationDto(profile);
		});
	}

	private async lockedProfile(
		manager: EntityManager,
		organizationId: string
	): Promise<HostProfile> {
		const profile = await manager.findOne(
			HostProfile,
			{ organizationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		return profile ?? manager.create(HostProfile, { organizationId });
	}
}
