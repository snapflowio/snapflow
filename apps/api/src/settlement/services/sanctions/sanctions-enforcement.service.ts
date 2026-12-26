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
import { FundingNoticeKind } from '../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../billing/events/funding-notice.event';
import { OnAsyncEvent } from '../../../common/decorators/on-async-event.decorator';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	cancelOrganizationEvacuation,
	startOrganizationEvacuation,
} from '../../../machine/utils/machine-revocation.util';
import { HostNoticeKind } from '../../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../../notification/events/host-notice.event';
import {
	enqueueFundingNotice,
	enqueueHostNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import { OrganizationEvents } from '../../../organization/constants/organization-events.constants';
import { OrganizationSuspensionKind } from '../../../organization/enums/organization-suspension-kind.enum';
import type { OrganizationCreatedEvent } from '../../../organization/events/organization-created.event';
import type { OrganizationMembershipChangedEvent } from '../../../organization/events/organization-membership-changed.event';
import { organizationsHoldingSuspension } from '../../../organization/queries/organization-suspension.query';
import { OrganizationSuspensionService } from '../../../organization/services/organization-suspension.service';
import {
	SANCTIONS_NOTICE_KEY,
	SANCTIONS_NOTICE_REASON,
} from '../../constants/sanctions.constants';
import { SANCTIONS_ENFORCEMENT } from '../../constants/sanctions-enforcement.constants';
import { SanctionsEvents } from '../../constants/sanctions-events.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import type { SanctionsCaseChangedEvent } from '../../events/sanctions-case-changed.event';
import { organizationHostKeys } from '../../queries/host-keys.query';
import { organizationsDeniedWithoutCase } from '../../queries/sanctions/denied-without-case.query';
import {
	holdsBlockedEarnings,
	lockedSanctionsCases,
	propertyHolder,
} from '../../queries/sanctions/property-holder.query';
import { casesWithOpenAppeal } from '../../queries/sanctions/sanctions-appeal.query';
import {
	blockedEarningsMicroUsd,
	dropUnconfirmedTransferBatches,
	organizationPostableMicroUsd,
	organizationsDueForEnforcement,
} from '../../queries/sanctions/sanctions-enforcement.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import {
	caseIsOpen,
	caseStopsService,
	enforcedStateOf,
} from '../../utils/sanctions/sanctions-enforcement.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { EarningsReductionService } from '../earnings/earnings-reduction.service';
import { SettlementWakeService } from '../settlement-wake.service';
import { SanctionsCaseService } from './sanctions-case.service';
import { SanctionsReportingService } from './sanctions-reporting.service';

const STAFF_REVIEW_STATUSES = [
	SanctionsCaseStatus.PENDING_REVIEW,
	SanctionsCaseStatus.DELISTING_CANDIDATE,
] as const;

type MembershipEvent =
	| OrganizationCreatedEvent
	| OrganizationMembershipChangedEvent;

@Injectable()
export class SanctionsEnforcementService {
	private readonly logger = new Logger(SanctionsEnforcementService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly suspensions: OrganizationSuspensionService,
		private readonly reductions: EarningsReductionService,
		private readonly wakes: SettlementWakeService,
		private readonly reporting: SanctionsReportingService,
		private readonly alerts: SettlementAlertService,
		private readonly cases: SanctionsCaseService
	) {}

	@OnAsyncEvent({ event: SanctionsEvents.CASE_CHANGED })
	async caseChanged(event: SanctionsCaseChangedEvent): Promise<void> {
		const { caseId, organizationId } = event;
		if (organizationId) await this.enforceOrAlert(organizationId);
		await this.attempt(`Alerting staff about sanctions case ${caseId}`, () =>
			this.alertStaff()
		);
	}

	@OnAsyncEvent({ event: OrganizationEvents.CREATED })
	@OnAsyncEvent({ event: OrganizationEvents.MEMBERSHIP_CHANGED })
	async membershipChanged(event: MembershipEvent): Promise<void> {
		await this.attempt(
			`Carrying the sanctions cases of user ${event.userId} over to the organizations they own`,
			() => this.cases.followMemberships()
		);
		await this.enforceOrAlert(event.organizationId);
	}

	async enforceDue(): Promise<void> {
		await this.attempt(
			'Carrying user sanctions cases over to their organizations',
			() => this.cases.followMemberships()
		);
		await this.attempt('Alerting staff about sanctions cases', () =>
			this.alertStaff()
		);
		const manager = this.entityManager.fork();
		const organizationIds = new Set([
			...(await organizationsDueForEnforcement(manager)),
			...(await organizationsHoldingSuspension(
				manager,
				OrganizationSuspensionKind.SANCTIONS
			)),
		]);
		for (const organizationId of organizationIds) {
			if (scopedAbortSignal()?.aborted) return;
			await this.enforceOrAlert(organizationId);
		}
	}

	private async enforceOrAlert(organizationId: string): Promise<void> {
		try {
			await this.enforce(organizationId);
		} catch (error) {
			const reason = errorMessage(error);
			this.logger.error(
				`Enforcing the sanctions cases of organization ${organizationId} failed; the enforcement job repeats it: ${reason}`
			);
			await this.attempt(
				`Alerting staff about the failed enforcement for organization ${organizationId}`,
				() =>
					this.alerts.raise(
						SettlementAlertKind.SANCTIONS_ENFORCEMENT_FAILED,
						`Applying the sanctions cases of organization ${organizationId} failed: ${reason}. Until it succeeds the measures of an open case may be missing, and the measures of a closed case (suspension, machine evacuation, unsent earnings blocks) may still be in place. The job retries every minute.`,
						organizationId
					)
			);
		}
	}

	private async attempt(
		step: string,
		work: () => Promise<void>
	): Promise<void> {
		try {
			await work();
		} catch (error) {
			this.logger.error(
				`${step} failed; the enforcement job repeats it: ${errorMessage(error)}`
			);
		}
	}

	async enforce(organizationId: string): Promise<void> {
		await this.applyCases(organizationId);
		await this.refreshProperty(organizationId);
		await this.followLockedEarnings(organizationId);
	}

	refreshProperty(organizationId: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			await this.refreshPropertyIn(manager, organizationId);
		});
	}

	async refreshPropertyIn(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		const property = await propertyHolder(manager, organizationId);
		if (!property || property.standing.releasedAt !== null) return;
		const { holder, standing, stopped } = property;
		const earnings = await blockedEarningsMicroUsd(manager, holder.id);
		const unposted = stopped
			? maxBigInt(
					await organizationPostableMicroUsd(manager, organizationId),
					standing.transferred.unposted
				)
			: standing.transferred.unposted;
		const blocked = (earnings + unposted).toString();
		if (
			holder.blockedPropertyMicroUsd === blocked &&
			holder.blockedUnpostedMicroUsd === unposted.toString()
		) {
			return;
		}
		manager.assign(holder, {
			blockedPropertyMicroUsd: blocked,
			blockedUnpostedMicroUsd: unposted.toString(),
		});
		await manager.flush();
		await this.reporting.refreshPropertyReports(manager, organizationId);
	}

	async alertStaff(): Promise<void> {
		const manager = this.entityManager.fork();
		const waiting = await manager.find(SanctionsCase, {
			status: { $in: [...STAFF_REVIEW_STATUSES] },
		});
		const deniedWithoutCase = await organizationsDeniedWithoutCase(
			manager,
			configuredEscrow(this.config)
		);
		for (const denied of deniedWithoutCase) {
			const batch = denied.closedCaseId
				? `Build the deposit release from sanctions case ${denied.closedCaseId} under Admin, Sanctions cases and execute it with the admin Safe`
				: 'No closed sanctions case names this organization, so allow the addresses again with the admin Safe by hand';
			await this.alerts.raise(
				SettlementAlertKind.SANCTIONS_DEPOSITS_DENIED,
				`Deposits are still denied on chain for ${denied.addresses.join(', ')} of organization ${denied.organizationId}, and no sanctions case stops its service any more. ${batch}. Until then the team cannot top up or pay for workloads.`,
				denied.organizationId
			);
		}
		await this.alerts.settle(
			SettlementAlertKind.SANCTIONS_DEPOSITS_DENIED,
			deniedWithoutCase.map(({ organizationId }) => organizationId)
		);
		const appealed = await casesWithOpenAppeal(manager);
		for (const caseId of appealed) {
			await this.alerts.raise(
				SettlementAlertKind.SANCTIONS_APPEAL,
				`Sanctions case ${caseId} has an appeal waiting for an answer. Read it under Admin, Sanctions cases, then clear the case or reject the appeal`,
				caseId
			);
		}
		await this.alerts.settle(SettlementAlertKind.SANCTIONS_APPEAL, appealed);
		const matched: string[] = [];
		const delisted: string[] = [];
		for (const found of waiting) {
			const subject = `${found.id}:${found.status}:${found.strength}`;
			const owner = found.organizationId
				? `organization ${found.organizationId}`
				: `a user without an organization (${found.subjectType} ${found.subjectId})`;
			if (found.status === SanctionsCaseStatus.PENDING_REVIEW) {
				matched.push(subject);
				await this.alerts.raise(
					SettlementAlertKind.SANCTIONS_MATCH,
					`Sanctions case ${found.id} (${found.side}, ${found.strength}) for ${owner} needs review by ${found.reviewDueAt.toISOString()} under Admin, Sanctions cases`,
					subject
				);
			} else {
				delisted.push(subject);
				await this.alerts.raise(
					SettlementAlertKind.SANCTIONS_DELISTED,
					`Every list entry behind sanctions case ${found.id} was removed. Confirm the delisting under Admin, Sanctions cases so service resumes and blocked property is released`,
					subject
				);
			}
		}
		await this.alerts.settle(SettlementAlertKind.SANCTIONS_MATCH, matched);
		await this.alerts.settle(SettlementAlertKind.SANCTIONS_DELISTED, delisted);
	}

	private async followSuspension(
		manager: EntityManager,
		organizationId: string,
		cases: readonly SanctionsCase[]
	): Promise<void> {
		const stopped = cases.some(caseStopsService);
		const held = await organizationsHoldingSuspension(
			manager,
			OrganizationSuspensionKind.SANCTIONS,
			[organizationId]
		);
		if (stopped && held.length === 0) {
			await this.suspensions.placeIn(
				manager,
				[organizationId],
				OrganizationSuspensionKind.SANCTIONS,
				{
					terms: {
						cleanupGracePeriodHours:
							SANCTIONS_ENFORCEMENT.STOPPED_CLEANUP_GRACE_HOURS,
					},
				}
			);
		} else if (!stopped && held.length > 0) {
			await this.suspensions.liftIn(
				manager,
				[organizationId],
				OrganizationSuspensionKind.SANCTIONS
			);
		}
	}

	private applyCases(organizationId: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const cases = await lockedSanctionsCases(manager, organizationId);
			await this.followSuspension(manager, organizationId, cases);
			const now = await databaseNow(manager);
			const stopped = await this.stopServices(
				manager,
				organizationId,
				cases,
				now
			);
			const changed = cases.filter(
				(found) => found.enforcedState !== enforcedStateOf(found)
			);
			for (const found of changed) {
				await this.applyCase(manager, organizationId, found, now);
			}
			const lastClosed = changed.find((found) => !caseIsOpen(found));
			if (lastClosed && !cases.some(caseIsOpen)) {
				await this.noticeCleared(manager, organizationId, lastClosed, now);
			}
			const evacuation = await this.followEvacuation(
				manager,
				organizationId,
				cases
			);
			if (changed.length > 0 || stopped || evacuation) {
				await this.wakes.wakeOrganizationMachines(manager, organizationId);
			}
		});
	}

	private async followEvacuation(
		manager: EntityManager,
		organizationId: string,
		cases: readonly SanctionsCase[]
	): Promise<boolean> {
		if (cases.some(caseStopsService)) {
			const started = await startOrganizationEvacuation(
				manager,
				organizationId
			);
			if (started.length === 0) return false;
			this.logger.warn(
				`Evacuating machines ${started.join(', ')} of organization ${organizationId} for its sanctions cases: no new placements, workloads move off and every volume gets a final backup; nothing is erased without a confirmed case`
			);
			return true;
		}
		const cancelled = await cancelOrganizationEvacuation(
			manager,
			organizationId
		);
		if (cancelled.length === 0) return false;
		this.logger.log(
			`Cancelled the evacuation of machines ${cancelled.join(', ')} of organization ${organizationId}: no sanctions case stops its service any more. The machines are back as they were and the workloads the hold stopped on them are started again`
		);
		return true;
	}

	private async stopServices(
		manager: EntityManager,
		organizationId: string,
		cases: readonly SanctionsCase[],
		now: Date
	): Promise<boolean> {
		const stopping = cases.filter(caseStopsService);
		if (stopping.length === 0) return false;
		const newlyStopped = stopping.filter(
			({ servicesStoppedAt }) => servicesStoppedAt === null
		);
		for (const found of newlyStopped) found.servicesStoppedAt = now;
		const [firstStopped] = newlyStopped;
		if (firstStopped && newlyStopped.length === stopping.length) {
			await this.noticeStopped(manager, organizationId, firstStopped, now);
		}
		return newlyStopped.length > 0;
	}

	private async applyCase(
		manager: EntityManager,
		organizationId: string,
		found: SanctionsCase,
		now: Date
	): Promise<void> {
		if (found.status === SanctionsCaseStatus.CONFIRMED) {
			await this.reporting.caseConfirmed(manager, found);
		} else if (caseIsOpen(found) && !caseStopsService(found)) {
			await this.noticeReviewPending(manager, organizationId, found, now);
		}
		found.enforcedState = enforcedStateOf(found);
		this.logger.log(
			`Applied sanctions case ${found.id} (${found.side}, ${found.strength}, ${found.status})`
		);
	}

	private async followLockedEarnings(organizationId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const property = await propertyHolder(manager, organizationId);
			if (!property?.confirmed) {
				await this.withdrawUnsentBlocks(manager, organizationId);
				await this.dropUnconfirmedTransfers(manager, organizationId);
				return;
			}
			if (!holdsBlockedEarnings(property)) return;
			const hostAddresses = (
				await organizationHostKeys(manager, organizationId)
			).map(({ address }) => address);
			const locked = await this.reductions.lockedAvailable(
				manager,
				hostAddresses
			);
			for (const [hostAddress, amountMicroUsd] of locked) {
				if (amountMicroUsd === 0n) continue;
				await this.reductions.reduce(manager, {
					hostAddress,
					hostOrganizationId: organizationId,
					reason: EarningsReductionReason.SANCTIONS_BLOCK,
					chargeIds: [],
					customerRefundId: null,
					sanctionsCaseId: property.holder.id,
					createdByUserId: null,
					amountMicroUsd,
				});
			}
		});
	}

	private async withdrawUnsentBlocks(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		const withdrawn = await this.reductions.withdrawUnsent(manager, {
			hostOrganizationId: organizationId,
			reason: EarningsReductionReason.SANCTIONS_BLOCK,
		});
		for (const reduction of withdrawn) {
			this.logger.log(
				`Withdrew the unsent sanctions block of ${reduction.amountMicroUsd} micro-USD on host ${reduction.hostAddress}: organization ${organizationId} has no staff-confirmed sanctions case any more`
			);
		}
	}

	private async dropUnconfirmedTransfers(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		for (const batchId of await dropUnconfirmedTransferBatches(
			manager,
			organizationId
		)) {
			this.logger.warn(
				`Discarded the open blocked property transfer batch ${batchId} of organization ${organizationId}: it moved collected earnings and no sanctions case is staff-confirmed any more. Do not execute its Safe file`
			);
		}
	}

	private async noticeStopped(
		manager: EntityManager,
		organizationId: string,
		found: SanctionsCase,
		now: Date
	): Promise<void> {
		await enqueueFundingNotice(
			manager,
			new FundingNoticeEvent(
				organizationId,
				noticeKey(SANCTIONS_NOTICE_KEY.SERVICE_REFUSED, found.id),
				{
					kind: FundingNoticeKind.SERVICE_REFUSED,
					reason: SANCTIONS_NOTICE_REASON.SERVICE_REFUSED,
				},
				now
			)
		);
		const hostKeys = await organizationHostKeys(manager, organizationId);
		if (hostKeys.length === 0) return;
		await enqueueHostNotice(
			manager,
			new HostNoticeEvent(
				organizationId,
				noticeKey(SANCTIONS_NOTICE_KEY.HOST_EARNINGS_BLOCKED, found.id),
				{
					kind: HostNoticeKind.HOST_EARNINGS_BLOCKED,
					reason: SANCTIONS_NOTICE_REASON.HOST_EARNINGS_BLOCKED,
				},
				now
			)
		);
	}

	private async noticeReviewPending(
		manager: EntityManager,
		organizationId: string,
		found: SanctionsCase,
		now: Date
	): Promise<void> {
		await enqueueFundingNotice(
			manager,
			new FundingNoticeEvent(
				organizationId,
				noticeKey(SANCTIONS_NOTICE_KEY.REVIEW_PENDING, found.id),
				{
					kind: FundingNoticeKind.SANCTIONS_REVIEW_PENDING,
					reviewDueAt: found.reviewDueAt.toISOString(),
				},
				now
			)
		);
	}

	private async noticeCleared(
		manager: EntityManager,
		organizationId: string,
		found: SanctionsCase,
		now: Date
	): Promise<void> {
		await enqueueFundingNotice(
			manager,
			new FundingNoticeEvent(
				organizationId,
				noticeKey(SANCTIONS_NOTICE_KEY.CLEARED, found.id),
				{ kind: FundingNoticeKind.SANCTIONS_CASE_CLEARED },
				now
			)
		);
	}
}
