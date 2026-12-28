/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import type { Redis } from 'ioredis';
import { BillingProfileEvents } from '../../../billing/constants/billing-profile-events.constants';
import { BillingProfile } from '../../../billing/entities/billing-profile.entity';
import type { BillingProfileUpdatedEvent } from '../../../billing/events/billing-profile-updated.event';
import { evidencedCountries } from '../../../billing/utils/billing-profile/country-evidence.util';
import { OnAsyncEvent } from '../../../common/decorators/on-async-event.decorator';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { incrementInSlidingWindow } from '../../../infra/redis/utils/redis-window-counter.util';
import { LocationEvents } from '../../../location/constants/location-events.constants';
import type { SanctionedRegionRefusedEvent } from '../../../location/events/sanctioned-region-refused.event';
import type { UserSignInLocatedEvent } from '../../../location/events/user-sign-in-located.event';
import { HostProfile } from '../../../marketplace/entities/host-profile.entity';
import { User } from '../../../user/entities/user.entity';
import {
	SANCTIONS_REGION_REPEAT,
	SANCTIONS_RESCREEN,
} from '../../constants/sanctions.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { ownedOrganizationIds } from '../../queries/sanctions/member-organizations.query';
import {
	OBSERVED_SOURCE_KINDS,
	type ObservedSourceKind,
	unobservedSourceKeys,
} from '../../queries/sanctions/unobserved-subjects.query';
import { hostProfileObservation } from '../../utils/sanctions/sanctions-observation.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SanctionsCaseService } from './sanctions-case.service';
import { SanctionsSubjectService } from './sanctions-subject.service';

@Injectable()
export class SanctionsObservationService {
	private readonly logger = new Logger(SanctionsObservationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly subjects: SanctionsSubjectService,
		private readonly cases: SanctionsCaseService,
		private readonly alerts: SettlementAlertService
	) {}

	async observeUnobserved(): Promise<void> {
		const failed: string[] = [];
		for (const kind of OBSERVED_SOURCE_KINDS) {
			let after: string | null = null;
			for (;;) {
				scopedAbortSignal()?.throwIfAborted();
				const keys: string[] = await unobservedSourceKeys(
					this.entityManager.fork(),
					kind,
					after,
					SANCTIONS_RESCREEN.BATCH_SIZE
				);
				for (const key of keys) {
					await this.observeSource(kind, key).catch((error: unknown) => {
						failed.push(`${kind} ${key}`);
						this.logger.error(
							`Screening the ${kind} ${key} failed: ${errorMessage(error)}`
						);
					});
				}
				const last = keys.at(-1);
				if (!last || keys.length < SANCTIONS_RESCREEN.BATCH_SIZE) break;
				after = last;
			}
		}
		if (failed.length === 0) return;
		const sample = failed
			.slice(0, SANCTIONS_RESCREEN.ALERT_SUBJECT_SAMPLE)
			.join(', ');
		await this.alerts.raise(
			SettlementAlertKind.SANCTIONS_RESCREEN_FAILED,
			`Sanctions screening of new or changed details failed for ${failed.length} records (${sample}). They are not screened with their current details and are tried again on every list sync run; the API log has the error of each.`
		);
	}

	private observeSource(kind: ObservedSourceKind, key: string): Promise<void> {
		switch (kind) {
			case SanctionsSubjectKind.USER:
				return this.observeUser(key);
			case SanctionsSubjectKind.BILLING_PROFILE:
				return this.observeBillingProfile(key);
			case SanctionsSubjectKind.HOST_PROFILE:
				return this.observeHostProfile(key);
			case SanctionsSubjectKind.TEAM_SAFE:
				return this.observeTeamSafe(key);
		}
	}

	private async observeUser(userId: string, country?: string): Promise<void> {
		const user = await this.entityManager
			.fork()
			.findOne(User, { id: userId }, { fields: ['name', 'updatedAt'] });
		if (!user) return;
		await this.subjects.observe({
			kind: SanctionsSubjectKind.USER,
			reference: userId,
			organizationId: null,
			side: SanctionsCaseSide.CUSTOMER,
			names: [user.name],
			...(country ? { countries: [country] } : {}),
			dataVersionAt: user.updatedAt,
		});
	}

	private async observeBillingProfile(organizationId: string): Promise<void> {
		const profile = await this.entityManager
			.fork()
			.findOne(BillingProfile, { organizationId });
		if (!profile) return;
		await this.subjects.observe({
			kind: SanctionsSubjectKind.BILLING_PROFILE,
			reference: organizationId,
			organizationId,
			side: SanctionsCaseSide.CUSTOMER,
			names: [profile.legalName, profile.vatIdValidationName].flatMap(
				(name) => name ?? []
			),
			countries: evidencedCountries(profile),
			dataVersionAt: profile.updatedAt,
		});
	}

	private async observeHostProfile(organizationId: string): Promise<void> {
		const profile = await this.entityManager
			.fork()
			.findOne(HostProfile, { organizationId });
		if (profile) await this.subjects.observe(hostProfileObservation(profile));
	}

	private async observeTeamSafe(teamWalletId: string): Promise<void> {
		const wallet = await this.entityManager
			.fork()
			.findOne(TeamWallet, { id: teamWalletId });
		if (!wallet?.organizationId) return;
		await this.subjects.observe({
			kind: SanctionsSubjectKind.TEAM_SAFE,
			reference: wallet.safeAddress.toLowerCase(),
			organizationId: wallet.organizationId,
			side: SanctionsCaseSide.CUSTOMER,
			address: wallet.safeAddress,
			dataVersionAt: wallet.createdAt,
		});
	}

	@OnAsyncEvent({ event: LocationEvents.SANCTIONED_REGION_REFUSED })
	async regionRefused(event: SanctionedRegionRefusedEvent): Promise<void> {
		const subjectId = event.userId ?? event.organizationId;
		if (!subjectId) return;
		try {
			const refusals = await incrementInSlidingWindow(
				this.redis,
				`${SANCTIONS_REGION_REPEAT.KEY_PREFIX}${subjectId}`,
				SANCTIONS_REGION_REPEAT.WINDOW_SECONDS
			);
			if (refusals <= SANCTIONS_REGION_REPEAT.THRESHOLD) return;
			await this.openRegionCase(event, subjectId);
		} catch (error) {
			this.logger.error(
				`Recording the sanctioned region refusal of ${subjectId} failed: ${errorMessage(error)}`
			);
		}
	}

	@OnAsyncEvent({ event: LocationEvents.USER_SIGN_IN_LOCATED })
	async userSignedIn(event: UserSignInLocatedEvent): Promise<void> {
		try {
			await this.observeUser(event.userId, event.country);
		} catch (error) {
			this.logger.error(
				`Screening user ${event.userId} after sign-in failed; the list sync job repeats it: ${errorMessage(error)}`
			);
		}
	}

	@OnAsyncEvent({ event: BillingProfileEvents.UPDATED })
	async billingProfileUpdated(
		event: BillingProfileUpdatedEvent
	): Promise<void> {
		try {
			await this.observeBillingProfile(event.organizationId);
		} catch (error) {
			this.logger.error(
				`Screening the billing details of organization ${event.organizationId} failed; the list sync job repeats it: ${errorMessage(error)}`
			);
		}
	}

	private async openRegionCase(
		event: SanctionedRegionRefusedEvent,
		subjectId: string
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const organizationIds = await this.refusedOrganizations(manager, event);
			for (const organizationId of organizationIds) {
				await this.cases.open(manager, {
					organizationId,
					side: SanctionsCaseSide.CUSTOMER,
					subjectType: SANCTIONS_REGION_REPEAT.SUBJECT_REFERENCE,
					subjectId,
					strength: SanctionsCaseStrength.REGION,
					sources: [],
				});
			}
		});
	}

	private async refusedOrganizations(
		manager: EntityManager,
		event: SanctionedRegionRefusedEvent
	): Promise<(string | null)[]> {
		if (!event.userId) return [event.organizationId];
		const organizations = await ownedOrganizationIds(manager, event.userId);
		return organizations.length > 0 ? organizations : [null];
	}
}
