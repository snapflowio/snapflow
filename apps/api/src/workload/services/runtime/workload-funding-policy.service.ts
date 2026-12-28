/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { MINIMUM_BILLABLE_HOURLY_MICRO_USD } from '../../../billing/constants/billing-admission.constants';
import {
	FUNDING_POLICY,
	FundingEvents,
	FundingNoticeKind,
} from '../../../billing/constants/funding.constants';
import { OrganizationFunding } from '../../../billing/entities/organization-funding.entity';
import { ApiKeyBudgetExhaustedEvent } from '../../../billing/events/api-key-budget-exhausted.event';
import {
	type FundingNotice,
	FundingNoticeEvent,
} from '../../../billing/events/funding-notice.event';
import { unfundedDeletions } from '../../../billing/queries/unfunded-deletions.query';
import { ApiKeyBudgetService } from '../../../billing/services/api-key-budget.service';
import { FundingStateService } from '../../../billing/services/funding-state.service';
import { dueDeletionReminders } from '../../../billing/utils/funding/deletion-reminder.util';
import { MINIMUM_FUNDING_CHANGE } from '../../../billing/utils/funding/funding-change.util';
import {
	computeExhausted,
	type FundingState,
	funded,
} from '../../../billing/utils/funding/funding-state.util';
import {
	disksReleaseAt,
	type FundingStop,
	fundingStop,
	storedDataDeleteAt,
} from '../../../billing/utils/funding/funding-stop.util';
import {
	coverageMicroUsd,
	runwayWarning,
	warningIsNew,
} from '../../../billing/utils/funding/runway.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMinutes } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	cooldownNoticeKey,
	enqueueApiKeyBudgetExhausted,
	enqueueFundingNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import { AutoTopUpCoverage } from '../../../settlement/enums/auto-top-up/auto-top-up-coverage.enum';
import { AutoTopUpStatus } from '../../../settlement/enums/auto-top-up/auto-top-up-status.enum';
import {
	autoTopUpsState,
	topUpSentSince,
} from '../../../settlement/queries/auto-top-up/auto-top-up-state.query';
import { topUpCoverage } from '../../../settlement/utils/auto-top-up/auto-top-up-funding.util';
import { configuredDepositRouter } from '../../../settlement/utils/escrow/escrow-identity.util';
import { UNBUDGETED_START } from '../../constants/start-admission.constants';
import { startSandboxSchema } from '../../dto/placement.dto';
import { Workload } from '../../entities/workload.entity';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadIdlePolicyManager } from '../../managers/workload-idle-policy.manager';
import { fundingPolicyCandidates } from '../../queries/workload-funding-candidates.query';
import { WorkloadLifecycleService } from '../lifecycle/workload-lifecycle.service';
import { UnfundedDiskReleaseService } from './unfunded-disk-release.service';
import { UnfundedStorageTrimService } from './unfunded-storage-trim.service';

const RESTARTABLE_STATES = [WorkloadState.STOPPED, WorkloadState.ARCHIVED];

interface FundingDecision {
	now: Date;
	stop: FundingStop | null;
}

interface FundingPass {
	manager: EntityManager;
	stored: OrganizationFunding;
	state: FundingState;
	now: Date;
}

@Injectable()
export class WorkloadFundingPolicyService {
	private readonly logger = new Logger(WorkloadFundingPolicyService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly fundingStates: FundingStateService,
		private readonly apiKeyBudgets: ApiKeyBudgetService,
		private readonly idlePolicy: WorkloadIdlePolicyManager,
		private readonly config: TypedConfigService,
		private readonly disks: UnfundedDiskReleaseService,
		private readonly storage: UnfundedStorageTrimService,
		private readonly lifecycle: WorkloadLifecycleService
	) {}

	async apply(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const candidates = await fundingPolicyCandidates(this.entityManager);
			for (const id of candidates) {
				try {
					await this.applyToOrganization(id);
				} catch (error) {
					this.logger.error(
						`Funding policy failed for organization ${id}: ${errorMessage(error)}`
					);
				}
			}
			await this.stopExhaustedApiKeys();
		});
	}

	private async applyToOrganization(organizationId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const state = await this.fundingStates.of(manager, organizationId);
		const decision = await manager.transactional((transaction) =>
			this.decide(transaction, organizationId, state)
		);
		if (!decision) return;
		if (decision.stop) {
			await this.enforceStop(organizationId, decision.stop, decision.now);
		} else {
			await this.restartFundsStopped(organizationId);
		}
	}

	private async decide(
		manager: EntityManager,
		organizationId: string,
		state: FundingState
	): Promise<FundingDecision | null> {
		const now = await databaseNow(manager);
		const stored =
			(await manager.findOne(
				OrganizationFunding,
				{ organizationId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			)) ?? manager.create(OrganizationFunding, { organizationId });
		const pass: FundingPass = { manager, stored, state, now };
		const stopped = fundingStop(stored);
		if (stopped && !funded(state, MINIMUM_FUNDING_CHANGE)) {
			await this.whileStopped(pass, stopped);
		} else if (stopped) {
			manager.assign(stored, {
				computeStoppedAt: null,
				resumeMicroUsd: null,
				runwayWarning: null,
				runwayWarnedAt: null,
			});
		} else if (computeExhausted(state)) {
			const waitedSince = addMinutes(now, -FUNDING_POLICY.stopMarginMinutes);
			if (await topUpSentSince(manager, organizationId, waitedSince)) {
				return null;
			}
			await this.stop(pass);
		} else {
			await this.warn(pass);
		}
		if (!stored.computeStoppedAt && state.owedMicroUsd.isZero()) {
			stored.storageUnpaidSince = null;
		}
		return { now, stop: fundingStop(stored) };
	}

	private async stop({
		manager,
		stored,
		state,
		now,
	}: FundingPass): Promise<void> {
		const stop: FundingStop = {
			computeStoppedAt: now,
			storageUnpaidSince: stored.storageUnpaidSince ?? now,
		};
		manager.assign(stored, {
			...stop,
			resumeMicroUsd: coverageMicroUsd(
				state.burnMicroUsdPerHour,
				FUNDING_POLICY.startCoverageSeconds
			).toString(),
			runwayWarning: null,
		});
		await this.notify(
			manager,
			stored.organizationId,
			`compute-stopped:${stored.organizationId}:${now.getTime()}`,
			{
				kind: FundingNoticeKind.COMPUTE_STOPPED,
				...(await unfundedDeletions(manager, stored.organizationId, stop)),
				...(state.storageMicroUsdPerHour.isPositive() && {
					storageMicroUsdPerHour: state.storageMicroUsdPerHour.toString(),
				}),
			},
			now
		);
	}

	private async whileStopped(
		{ manager, stored, state, now }: FundingPass,
		stop: FundingStop
	): Promise<void> {
		const { organizationId } = stored;
		if (now >= disksReleaseAt(stop)) {
			stored.resumeMicroUsd = state.escrow.spendableMicroUsd
				.subtract(state.owedMicroUsd)
				.nonnegative()
				.add(MINIMUM_BILLABLE_HOURLY_MICRO_USD)
				.max(state.resumeMicroUsd)
				.toString();
		}
		const reminders = dueDeletionReminders(
			now,
			await unfundedDeletions(manager, organizationId, stop),
			state
		);
		for (const { key, notice } of reminders) {
			await this.notify(
				manager,
				organizationId,
				noticeKey(key, organizationId, stop.computeStoppedAt.getTime()),
				notice,
				now
			);
		}
	}

	private async enforceStop(
		organizationId: string,
		stop: FundingStop,
		now: Date
	): Promise<void> {
		await this.idlePolicy.stopAndArchiveRented(organizationId);
		const releaseAt = disksReleaseAt(stop);
		if (now >= releaseAt) {
			await this.disks.release(organizationId, releaseAt, now);
		}
		if (now >= storedDataDeleteAt(stop)) {
			await this.storage.trim(organizationId);
		}
	}

	private notify(
		manager: EntityManager,
		organizationId: string,
		noticeId: string,
		notice: FundingNotice,
		now: Date
	): Promise<void> {
		return enqueueFundingNotice(
			manager,
			new FundingNoticeEvent(organizationId, noticeId, notice, now)
		);
	}

	private async restartFundsStopped(organizationId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const workloads = await manager.find(Workload, {
			organizationId,
			fundsStoppedAt: { $ne: null },
			pending: false,
			abuseHold: false,
			state: { $in: RESTARTABLE_STATES },
		});
		for (const workload of workloads) {
			try {
				await this.lifecycle.start(
					workload,
					startSandboxSchema.parse({}),
					UNBUDGETED_START
				);
			} catch (error) {
				this.logger.warn(
					`Could not restart workload ${workload.id} after funding returned: ${errorMessage(error)}`
				);
			}
		}
	}

	private async warn({
		manager,
		stored,
		state,
		now,
	}: FundingPass): Promise<void> {
		const { organizationId } = stored;
		const level = runwayWarning(state.runwaySeconds);
		if (level === null || state.runwaySeconds === null) {
			stored.runwayWarning = null;
			return;
		}
		if (!warningIsNew(level, stored.runwayWarning)) return;
		if (await this.toppedUp(organizationId, state)) return;
		stored.runwayWarning = level;
		stored.runwayWarnedAt = now;
		await this.notify(
			manager,
			organizationId,
			`runway:${organizationId}:${level}:${now.getTime()}`,
			{
				kind: FundingNoticeKind.RUNWAY_WARNING,
				warning: level,
				runwaySeconds: state.runwaySeconds.toString(),
				burnMicroUsdPerHour: state.burnMicroUsdPerHour.toString(),
			},
			now
		);
	}

	private async toppedUp(
		organizationId: string,
		state: FundingState
	): Promise<boolean> {
		const { items } = await autoTopUpsState(
			this.entityManager.fork(),
			configuredDepositRouter(this.config),
			organizationId
		);
		return items.some(
			({ status, limits }) =>
				status === AutoTopUpStatus.ON &&
				limits !== null &&
				topUpCoverage(limits, state) === AutoTopUpCoverage.COVERED
		);
	}

	private async stopExhaustedApiKeys(): Promise<void> {
		const manager = this.entityManager.fork();
		for (const budget of await this.apiKeyBudgets.spendExhaustedBudgets()) {
			const stopped = await this.idlePolicy.stopApiKeyWorkloads(
				budget.apiKeyId
			);
			if (stopped === 0 || budget.computeSpendLimitMicroUsd === null) continue;
			const now = await databaseNow(manager);
			await enqueueApiKeyBudgetExhausted(
				manager,
				new ApiKeyBudgetExhaustedEvent(
					budget.organizationId,
					cooldownNoticeKey(
						now,
						FUNDING_POLICY.apiKeyBudgetWindowDays * SECONDS_PER_DAY,
						FundingEvents.API_KEY_BUDGET_EXHAUSTED,
						budget.apiKeyId,
						String(budget.updatedAt.getTime())
					),
					budget.apiKeyId,
					budget.computeSpendLimitMicroUsd,
					stopped,
					now
				)
			);
		}
	}
}
