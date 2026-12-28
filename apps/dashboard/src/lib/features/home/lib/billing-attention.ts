/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BILLING_FIX_LABELS,
	BillingFix,
	type BillingNotice,
	billingFixHref,
} from '#lib/features/billing/lib/overview/billing-overview.ts';
import {
	type AttentionAction,
	AttentionArea,
	type AttentionItem,
	AttentionSeverity,
} from './attention-item.ts';

function billingAction(
	notice: BillingNotice,
	canManage: boolean
): AttentionAction | undefined {
	if (!canManage && notice.fix !== BillingFix.Support) return undefined;
	return {
		label: BILLING_FIX_LABELS[notice.fix],
		href: billingFixHref(notice.fix),
	};
}

export function billingAttentionItems(
	notices: readonly BillingNotice[],
	canManage: boolean
): AttentionItem[] {
	return notices.map((notice) => ({
		id: notice.id,
		area: AttentionArea.Billing,
		severity: notice.severity,
		tone: notice.tone,
		title: notice.title,
		description: notice.description,
		action: billingAction(notice, canManage),
		global: notice.severity === AttentionSeverity.Blocking,
	}));
}
