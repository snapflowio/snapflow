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
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { keysetPages } from '../../common/utils/pagination/keyset-pages.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	enqueueLimitsNotice,
	noticeKey,
} from '../../notification/utils/notice-outbox.util';
import { LimitsNoticeKind } from '../../organization/constants/organization-quota-tier.constants';
import { Organization } from '../../organization/entities/organization.entity';
import { LimitsNoticeEvent } from '../../organization/events/limits-notice.event';
import { WorkloadNetworkControlService } from '../../workload/services/runtime/workload-network-control.service';
import {
	EGRESS_QUOTA_NOTICE_KEY,
	EGRESS_TIER_SWEEP,
} from '../constants/egress-tier.constants';
import {
	type OrganizationEgressTierDto,
	toOrganizationEgressTierDto,
} from '../dto/organization-egress-tier.dto';
import type { EgressTier } from '../enums/egress-tier.enum';
import { deleteEgressMonthsBefore } from '../queries/organization-egress-month.query';
import { staleWorkloadEgressRates } from '../queries/workload-egress-rate.query';
import type { EgressTierState } from '../types/egress-tier.types';
import { egressMonthStart } from '../utils/egress-tier.util';
import { EgressPolicyService } from './egress-policy.service';

@Injectable()
export class EgressTierService {
	private readonly logger = new Logger(EgressTierService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly policy: EgressPolicyService,
		private readonly networkControl: WorkloadNetworkControlService
	) {}

	async overview(organizationId: string): Promise<OrganizationEgressTierDto> {
		return toOrganizationEgressTierDto(
			await this.policy.state(this.entityManager.fork(), organizationId),
			this.policy.policy()
		);
	}

	async setOverride(
		organizationId: string,
		tier: EgressTier | null,
		actorUserId: string
	): Promise<OrganizationEgressTierDto> {
		await this.entityManager.fork().transactional(async (manager) => {
			const organization = await manager.findOne(
				Organization,
				{ id: organizationId, deletedAt: null },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!organization) {
				throw new NotFoundException(`Organization ${organizationId} not found`);
			}
			organization.egressTierOverride = tier;
			organization.egressTierOverrideSetBy = actorUserId;
			organization.egressTierOverrideSetAt = await databaseNow(manager);
		});
		await this.reconcile([organizationId]);
		return this.overview(organizationId);
	}

	async sweep(): Promise<void> {
		const manager = this.entityManager.fork();
		await deleteEgressMonthsBefore(
			manager,
			egressMonthStart(await databaseNow(manager))
		);
		for await (const batch of keysetPages({
			limit: EGRESS_TIER_SWEEP.batchSize,
			load: (
				after: string | null,
				limit
			): Promise<Pick<Organization, 'id'>[]> =>
				manager.find(
					Organization,
					{ deletedAt: null, ...(after && { id: { $gt: after } }) },
					{
						fields: ['id'],
						orderBy: { id: 'ASC' },
						limit,
						disableIdentityMap: true,
					}
				),
			keyOf: ({ id }) => id,
		})) {
			await this.reconcile(batch.map(({ id }) => id));
		}
	}

	private async reconcile(organizationIds: readonly string[]): Promise<void> {
		const manager = this.entityManager.fork();
		const states = await this.policy.states(manager, organizationIds);
		await this.noticeOverQuota(
			manager,
			states.filter((state) => state.overQuota)
		);
		const stale = await staleWorkloadEgressRates(
			manager,
			states.map((state) => ({
				organizationId: state.standing.organizationId,
				bandwidthBps: state.bandwidthBps,
			}))
		);
		for (const { workloadId, bandwidthBps } of stale) {
			await this.applyLogged(workloadId, bandwidthBps);
		}
	}

	private async noticeOverQuota(
		manager: EntityManager,
		states: readonly EgressTierState[]
	): Promise<void> {
		if (states.length === 0) return;
		const now = await databaseNow(manager);
		const overQuotaMbps = this.policy.policy().overQuotaMbps;
		for (const { standing, limits, monthStartedAt } of states) {
			if (limits.monthlyGib === null) continue;
			await enqueueLimitsNotice(
				manager,
				new LimitsNoticeEvent(
					standing.organizationId,
					noticeKey(
						EGRESS_QUOTA_NOTICE_KEY,
						standing.organizationId,
						monthStartedAt.getTime()
					),
					{
						kind: LimitsNoticeKind.EGRESS_QUOTA_REACHED,
						monthlyGib: limits.monthlyGib,
						overQuotaMbps,
					},
					now
				)
			);
		}
	}

	private async applyLogged(
		workloadId: string,
		bandwidthBps: number | null
	): Promise<void> {
		try {
			await this.networkControl.applyEgressTierRate(workloadId, bandwidthBps);
		} catch (error) {
			this.logger.error(
				`Could not apply the egress tier rate to workload ${workloadId}: ${errorMessage(error)}`,
				errorStack(error)
			);
		}
	}
}
