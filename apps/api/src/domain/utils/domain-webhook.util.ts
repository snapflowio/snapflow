/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import type { WebhookPublication } from '../../webhook/types/webhook-payload.types';
import { occurrenceWebhook } from '../../webhook/utils/resource-webhook.util';
import type { Domain } from '../entities/domain.entity';

const DOMAIN_STATE_WEBHOOK_EVENT: Partial<
	Record<DomainVerificationState, WebhookEventType>
> = {
	[DomainVerificationState.ACTIVE]: WebhookEventType.DOMAIN_VERIFIED,
	[DomainVerificationState.FAILED]: WebhookEventType.DOMAIN_FAILED,
};

export function domainStateWebhook(domain: Domain): WebhookPublication | null {
	const type = DOMAIN_STATE_WEBHOOK_EVENT[domain.verificationState];
	if (!type) return null;
	return occurrenceWebhook({
		organizationId: domain.organizationId,
		type,
		resourceId: domain.id,
		data: {
			domainId: domain.id,
			organizationId: domain.organizationId,
			serviceId: domain.serviceId,
			sandboxId: domain.sandboxId,
			host: domain.host,
			path: domain.path,
			verificationState: domain.verificationState,
			lastError: domain.lastError,
		},
	});
}
