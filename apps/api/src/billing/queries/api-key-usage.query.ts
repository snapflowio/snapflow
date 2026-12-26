/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { IsolationLevel } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { addDays } from '../../common/utils/time.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { UsageMode } from '../../usage/constants/usage-lifecycle.constants';
import { CAPACITY_HOLD } from '../../workload/values/workload-hold-policy.value';
import { FUNDING_POLICY } from '../constants/funding.constants';
import { COMPUTE_BILLING_LINE_SQL } from '../utils/line-item/billing-line-category.util';
import { EFFECTIVE_BILLING_LINE_AMOUNT_SQL } from '../utils/line-item/billing-line-query.util';
import { liveAccrualByPlacement } from './live-accrual.query';
import { hourlyBurn, workloadBurn } from './price-burn.query';

export interface ApiKeyUsage {
	computeSpendMicroUsd: MicroUsd;
	computeBurnMicroUsdPerHour: MicroUsd;
	runningSandboxes: number;
}

const BILLED_COMPUTE_SQL = `
	SELECT COALESCE(SUM(${EFFECTIVE_BILLING_LINE_AMOUNT_SQL}), 0)::text AS total
	FROM billing_line_item line
	JOIN workload ON workload.id = line."workloadId"
	WHERE workload."apiKeyId" = ? AND line."periodEnd" >= ? AND ${COMPUTE_BILLING_LINE_SQL}`;

const RUNNING_SANDBOXES_HOLD = CAPACITY_HOLD.computeSql('workload');

const RUNNING_SANDBOXES_SQL = `
	SELECT count(*)::text AS count FROM workload
	WHERE workload."apiKeyId" = ? AND ${RUNNING_SANDBOXES_HOLD.sql}`;

const PRICED_SANDBOXES_SQL = `
	SELECT price."workloadId" AS id
	FROM placement_price price
	JOIN workload ON workload.id = price."workloadId"
	WHERE workload."apiKeyId" = ? AND price."endedAt" IS NULL`;

const RUNNING_PERIOD_SANDBOXES_SQL = `
	SELECT period."workloadId" AS id
	FROM workload_usage_periods period
	JOIN workload ON workload.id = period."workloadId"
	WHERE workload."apiKeyId" = ? AND period."endAt" IS NULL AND period.mode = ?`;

async function workloadIds(
	manager: EntityManager,
	sql: string,
	params: readonly unknown[]
): Promise<string[]> {
	return (await manager.execute<{ id: string }[]>(sql, [...params])).map(
		({ id }) => id
	);
}

async function runningComputeBurn(
	manager: EntityManager,
	apiKeyId: string
): Promise<MicroUsd> {
	const priced = await workloadIds(manager, PRICED_SANDBOXES_SQL, [apiKeyId]);
	if (priced.length === 0) return MicroUsd.ZERO;
	return hourlyBurn(
		(await workloadBurn(manager, { workloadId: { $in: priced } })).filter(
			({ running }) => running
		)
	);
}

async function runningComputeAccrual(
	manager: EntityManager,
	apiKeyId: string,
	observedAt: Date
): Promise<MicroUsd> {
	const running = await workloadIds(manager, RUNNING_PERIOD_SANDBOXES_SQL, [
		apiKeyId,
		UsageMode.FULL,
	]);
	if (running.length === 0) return MicroUsd.ZERO;
	const accrual = await liveAccrualByPlacement(
		manager,
		{ workloadId: { $in: running }, endAt: null, mode: UsageMode.FULL },
		observedAt
	);
	return MicroUsd.sum(accrual.values());
}

export async function apiKeyUsage(
	manager: EntityManager,
	apiKeyId: string
): Promise<ApiKeyUsage> {
	const observedAt = await databaseNow(manager);
	const accrued = await runningComputeAccrual(manager, apiKeyId, observedAt);
	const [billed] = await manager.execute<{ total: string }[]>(
		BILLED_COMPUTE_SQL,
		[apiKeyId, addDays(observedAt, -FUNDING_POLICY.apiKeyBudgetWindowDays)]
	);
	const [running] = await manager.execute<{ count: string }[]>(
		RUNNING_SANDBOXES_SQL,
		[apiKeyId, ...RUNNING_SANDBOXES_HOLD.bindings]
	);
	return {
		computeSpendMicroUsd: (billed
			? MicroUsd.parse(billed.total)
			: MicroUsd.ZERO
		).add(accrued),
		computeBurnMicroUsdPerHour: await runningComputeBurn(manager, apiKeyId),
		runningSandboxes: Number(running?.count ?? 0),
	};
}

export function apiKeyUsageSnapshot(
	manager: EntityManager,
	apiKeyId: string
): Promise<ApiKeyUsage> {
	return manager.transactional((snapshot) => apiKeyUsage(snapshot, apiKeyId), {
		isolationLevel: IsolationLevel.REPEATABLE_READ,
		readOnly: true,
	});
}
