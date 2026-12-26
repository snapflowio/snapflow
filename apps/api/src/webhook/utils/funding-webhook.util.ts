/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ApiKeyBudgetExhaustedEvent } from '../../billing/events/api-key-budget-exhausted.event';
import type { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import { FUNDING_NOTICE_WEBHOOK_EVENT } from '../constants/webhook-event-mapping.constants';
import { WebhookEventType } from '../enums/webhook-event-type.enum';
import type { WebhookPublication } from '../types/webhook-payload.types';
import { onceWebhook } from './resource-webhook.util';

export function fundingNoticeWebhook({
	organizationId,
	noticeId,
	notice: { kind, ...details },
	observedAt,
}: FundingNoticeEvent): WebhookPublication {
	return onceWebhook({
		organizationId,
		type: FUNDING_NOTICE_WEBHOOK_EVENT[kind],
		resourceId: noticeId,
		data: {
			noticeId,
			organizationId,
			observedAt: observedAt.toISOString(),
			...details,
		},
	});
}

export function apiKeyBudgetWebhook({
	organizationId,
	noticeId,
	apiKeyId,
	computeSpendLimitMicroUsd,
	stoppedSandboxes,
	observedAt,
}: ApiKeyBudgetExhaustedEvent): WebhookPublication {
	return onceWebhook({
		organizationId,
		type: WebhookEventType.USAGE_API_KEY_BUDGET_EXHAUSTED,
		resourceId: noticeId,
		data: {
			apiKeyId,
			organizationId,
			computeSpendLimitMicroUsd,
			stoppedSandboxes,
			observedAt: observedAt.toISOString(),
		},
	});
}
