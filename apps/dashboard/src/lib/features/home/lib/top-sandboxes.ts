/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingSandboxUsagePage } from '@snapflow/api-client';
import { DELETED_SANDBOX_LABEL } from '#lib/features/billing/lib/usage/billing-usage.ts';
import { sandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { sharePercent } from './share.ts';

export interface TopSandboxRow {
	id: string;
	name: string;
	href: string | null;
	totalMicroUsd: string;
	sharePercent: number;
}

export function topSandboxRows(page: BillingSandboxUsagePage): TopSandboxRow[] {
	const total = BigInt(page.totalMicroUsd);
	return page.items.map((usage) => ({
		id: usage.sandboxId,
		name: usage.sandboxName ?? DELETED_SANDBOX_LABEL,
		href: usage.sandboxName ? sandboxHref(usage.sandboxId) : null,
		totalMicroUsd: usage.totalMicroUsd,
		sharePercent: sharePercent(BigInt(usage.totalMicroUsd), total),
	}));
}

export function topSandboxesShare(page: BillingSandboxUsagePage): number {
	const top = page.items.reduce(
		(sum, usage) => sum + BigInt(usage.totalMicroUsd),
		0n
	);
	return sharePercent(top, BigInt(page.totalMicroUsd));
}
