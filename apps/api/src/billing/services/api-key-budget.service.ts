/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { ApiKey } from '../../auth/entities/api-key.entity';
import { AuthErrorCode } from '../../auth/enums/auth-error-code.enum';
import { API_KEY_BUDGET_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import {
	AUTH_CREDENTIAL_TYPES,
	type AuthCredential,
} from '../../common/types/organization-auth-context.types';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { keysetPages } from '../../common/utils/pagination/keyset-pages.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	cooldownNoticeKey,
	enqueueApiKeyBudgetExhausted,
} from '../../notification/utils/notice-outbox.util';
import { API_KEY_BUDGET_MESSAGES } from '../constants/billing-admission.constants';
import { FUNDING_POLICY, FundingEvents } from '../constants/funding.constants';
import type {
	ApiKeyBudgetDto,
	UpdateApiKeyBudgetDto,
} from '../dto/api-key-budget.dto';
import { ApiKeyBudget } from '../entities/api-key-budget.entity';
import { BillingRestriction } from '../enums/billing-restriction.enum';
import { ApiKeyBudgetExhaustedEvent } from '../events/api-key-budget-exhausted.event';
import { BillingRestrictedException } from '../exceptions/billing-restricted.exception';
import { runningLimitedBudgetKeys } from '../queries/api-key-budget-sweep.query';
import { runningOwnerWorkloads } from '../queries/api-key-owner-workload.query';
import {
	type ApiKeyUsage,
	apiKeyUsage,
	apiKeyUsageSnapshot,
} from '../queries/api-key-usage.query';
import { coverageMicroUsd, fundsExhausted } from '../utils/funding/runway.util';

type BudgetLimits = Pick<
	ApiKeyBudget,
	'computeSpendLimitMicroUsd' | 'maxConcurrentSandboxes'
>;

function remainingBudget(
	budget: BudgetLimits,
	usage: ApiKeyUsage
): MicroUsd | null {
	const limit = MicroUsd.parseNullable(budget.computeSpendLimitMicroUsd);
	return limit === null ? null : limit.subtract(usage.computeSpendMicroUsd);
}

function spendExhausted(
	remaining: MicroUsd | null,
	usage: ApiKeyUsage,
	stopHorizonMinutes: number
): boolean {
	return (
		remaining !== null &&
		(!remaining.isPositive() ||
			fundsExhausted(
				remaining,
				usage.computeBurnMicroUsdPerHour,
				stopHorizonMinutes * SECONDS_PER_MINUTE
			))
	);
}

function concurrencyExhausted(
	budget: BudgetLimits,
	usage: ApiKeyUsage
): boolean {
	return (
		budget.maxConcurrentSandboxes !== null &&
		usage.runningSandboxes >= budget.maxConcurrentSandboxes
	);
}

const STOP_HORIZON_MINUTES =
	FUNDING_POLICY.jobIntervalMinutes + FUNDING_POLICY.stopMarginMinutes;

@Injectable()
export class ApiKeyBudgetService {
	constructor(private readonly entityManager: EntityManager) {}

	async get(
		organizationId: string,
		apiKeyId: string
	): Promise<ApiKeyBudgetDto> {
		const manager = this.entityManager.fork();
		await this.assertOwned(manager, organizationId, apiKeyId);
		const budget = await manager.findOne(ApiKeyBudget, { apiKeyId });
		const limits: BudgetLimits = budget ?? {
			computeSpendLimitMicroUsd: null,
			maxConcurrentSandboxes: null,
		};
		const usage = await apiKeyUsageSnapshot(manager, apiKeyId);
		const remaining = remainingBudget(limits, usage);
		return {
			apiKeyId,
			...limits,
			computeSpendMicroUsd: usage.computeSpendMicroUsd.toString(),
			remainingMicroUsd: remaining?.nonnegative().toString() ?? null,
			computeBurnMicroUsdPerHour: usage.computeBurnMicroUsdPerHour.toString(),
			runningSandboxes: usage.runningSandboxes,
			exhausted:
				spendExhausted(remaining, usage, STOP_HORIZON_MINUTES) ||
				concurrencyExhausted(limits, usage),
		};
	}

	async update(
		organizationId: string,
		apiKeyId: string,
		input: UpdateApiKeyBudgetDto
	): Promise<ApiKeyBudgetDto> {
		await this.entityManager.fork().transactional(async (manager) => {
			await this.assertOwned(manager, organizationId, apiKeyId);
			if (
				input.computeSpendLimitMicroUsd === null &&
				input.maxConcurrentSandboxes === null
			) {
				await manager.nativeDelete(ApiKeyBudget, { apiKeyId });
				return;
			}
			await manager.upsert(
				ApiKeyBudget,
				{
					apiKeyId,
					organizationId,
					computeSpendLimitMicroUsd: input.computeSpendLimitMicroUsd,
					maxConcurrentSandboxes: input.maxConcurrentSandboxes,
					updatedAt: await databaseNow(manager),
				},
				{ onConflictFields: ['apiKeyId'] }
			);
		});
		return this.get(organizationId, apiKeyId);
	}

	async assertCanStart(
		manager: EntityManager,
		credential: AuthCredential,
		startingHourly: () => Promise<MicroUsd>
	): Promise<void> {
		if (credential.type !== AUTH_CREDENTIAL_TYPES.API_KEY) return;
		const budget = await this.lockedBudget(manager, credential.id);
		if (!budget) return;
		await this.assertWithin(
			budget,
			await apiKeyUsage(manager, credential.id),
			startingHourly
		);
	}

	async assertCanDeploy(
		manager: EntityManager,
		apiKeyId: string,
		ownerId: string
	): Promise<void> {
		const budget = await this.lockedBudget(manager, apiKeyId);
		if (!budget) return;
		const usage = await apiKeyUsage(manager, apiKeyId);
		const replaced = await runningOwnerWorkloads(manager, apiKeyId, ownerId);
		try {
			await this.assertWithin(
				budget,
				{ ...usage, runningSandboxes: usage.runningSandboxes - replaced },
				() => Promise.resolve(MicroUsd.ZERO)
			);
		} catch (error) {
			if (
				error instanceof BillingRestrictedException &&
				error.restriction !== BillingRestriction.API_KEY_CONCURRENCY_EXHAUSTED
			) {
				await this.noticeRefusedDeployment(budget);
			}
			throw error;
		}
	}

	private async lockedBudget(
		manager: EntityManager,
		apiKeyId: string
	): Promise<ApiKeyBudget | null> {
		await lockAdvisoryKey(manager, apiKeyId, API_KEY_BUDGET_LOCK_NAMESPACE);
		return manager.findOne(ApiKeyBudget, { apiKeyId });
	}

	private async noticeRefusedDeployment({
		organizationId,
		apiKeyId,
		computeSpendLimitMicroUsd,
		updatedAt,
	}: ApiKeyBudget): Promise<void> {
		if (computeSpendLimitMicroUsd === null) return;
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		await enqueueApiKeyBudgetExhausted(
			manager,
			new ApiKeyBudgetExhaustedEvent(
				organizationId,
				cooldownNoticeKey(
					now,
					FUNDING_POLICY.apiKeyBudgetWindowDays * SECONDS_PER_DAY,
					FundingEvents.API_KEY_BUDGET_EXHAUSTED,
					apiKeyId,
					String(updatedAt.getTime())
				),
				apiKeyId,
				computeSpendLimitMicroUsd,
				0,
				now
			)
		);
	}

	private async assertWithin(
		budget: ApiKeyBudget,
		usage: ApiKeyUsage,
		startingHourly: () => Promise<MicroUsd>
	): Promise<void> {
		const limit = MicroUsd.parseNullable(budget.computeSpendLimitMicroUsd);
		const remaining = limit?.subtract(usage.computeSpendMicroUsd) ?? null;
		if (limit && remaining && !remaining.isPositive()) {
			throw new BillingRestrictedException(
				BillingRestriction.API_KEY_BUDGET_EXHAUSTED,
				{
					requiredMicroUsd: usage.computeSpendMicroUsd,
					availableMicroUsd: limit,
				},
				API_KEY_BUDGET_MESSAGES.exhausted(usage.computeSpendMicroUsd, limit)
			);
		}
		if (concurrencyExhausted(budget, usage)) {
			throw new BillingRestrictedException(
				BillingRestriction.API_KEY_CONCURRENCY_EXHAUSTED,
				{
					requiredMicroUsd: MicroUsd.ZERO,
					availableMicroUsd: MicroUsd.ZERO,
				}
			);
		}
		if (remaining === null) return;
		const projected = coverageMicroUsd(
			usage.computeBurnMicroUsdPerHour.add(await startingHourly()),
			STOP_HORIZON_MINUTES * SECONDS_PER_MINUTE
		);
		if (remaining.lessThan(projected)) {
			throw new BillingRestrictedException(
				BillingRestriction.API_KEY_BUDGET_WOULD_BE_EXCEEDED,
				{ requiredMicroUsd: projected, availableMicroUsd: remaining },
				API_KEY_BUDGET_MESSAGES.wouldBeExceeded(
					remaining,
					projected,
					STOP_HORIZON_MINUTES
				)
			);
		}
	}

	async spendExhaustedBudgets(): Promise<ApiKeyBudget[]> {
		const pages = this.entityManager.fork();
		const exhausted: ApiKeyBudget[] = [];
		for await (const apiKeyIds of keysetPages({
			limit: FUNDING_POLICY.batchSize,
			load: (after: string | null, limit) =>
				runningLimitedBudgetKeys(pages, after, limit),
			keyOf: (apiKeyId) => apiKeyId,
		})) {
			const manager = this.entityManager.fork();
			const budgets = await manager.find(
				ApiKeyBudget,
				{ apiKeyId: { $in: apiKeyIds } },
				{ orderBy: { apiKeyId: 'ASC' } }
			);
			for (const budget of budgets) {
				scopedAbortSignal()?.throwIfAborted();
				const usage = await apiKeyUsageSnapshot(manager, budget.apiKeyId);
				if (
					spendExhausted(
						remainingBudget(budget, usage),
						usage,
						STOP_HORIZON_MINUTES
					)
				) {
					exhausted.push(budget);
				}
			}
		}
		return exhausted;
	}

	private async assertOwned(
		manager: EntityManager,
		organizationId: string,
		apiKeyId: string
	): Promise<void> {
		const key = await manager.findOne(
			ApiKey,
			{ id: apiKeyId, referenceId: organizationId },
			{ fields: ['id'] }
		);
		if (!key)
			throw new NotFoundException(
				apiError(
					AuthErrorCode.API_KEY_NOT_FOUND,
					'The API key was not found. Check the key ID; the key may have been deleted.'
				)
			);
	}
}
