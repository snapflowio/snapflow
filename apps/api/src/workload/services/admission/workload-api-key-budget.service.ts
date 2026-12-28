/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ApiKeyBudgetService } from '../../../billing/services/api-key-budget.service';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { WorkloadPlacementControlService } from '../../../placement/services/workload-placement-control.service';
import {
	type WorkloadQuoteInput,
	WorkloadQuoteService,
} from './workload-quote.service';

@Injectable()
export class WorkloadApiKeyBudgetService {
	constructor(
		private readonly apiKeyBudgets: ApiKeyBudgetService,
		private readonly quotes: WorkloadQuoteService,
		private readonly placementControl: WorkloadPlacementControlService
	) {}

	assertCreate(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		quote: WorkloadQuoteInput,
		callerAddress: string | undefined
	): Promise<void> {
		return this.apiKeyBudgets.assertCanStart(
			manager,
			authContext.credential,
			async () =>
				MicroUsd.parse(
					(
						await this.quotes.quote(
							quote,
							authContext.organizationId,
							callerAddress
						)
					).hourlyPriceMicroUsd
				)
		);
	}

	assertRuns(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		workloadId: string
	): Promise<void> {
		return this.apiKeyBudgets.assertCanStart(
			manager,
			authContext.credential,
			async () =>
				(await this.placementControl.currentHourlyGross(workloadId)) ??
				MicroUsd.ZERO
		);
	}
}
