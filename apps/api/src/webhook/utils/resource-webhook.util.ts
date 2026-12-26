/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { WEBHOOK_DEDUPLICATION_SEPARATOR } from '../constants/webhook-event-mapping.constants';
import type { WebhookPublication } from '../types/webhook-payload.types';

interface ResourceWebhook extends Omit<WebhookPublication, 'deduplicationKey'> {
	resourceId: string;
}

export function onceWebhook({
	resourceId,
	...publication
}: ResourceWebhook): WebhookPublication {
	return {
		...publication,
		deduplicationKey: deduplicationKey(publication.type, resourceId),
	};
}

export function occurrenceWebhook({
	occurrence = randomUUID(),
	resourceId,
	...publication
}: ResourceWebhook & { occurrence?: string }): WebhookPublication {
	return {
		...publication,
		deduplicationKey: deduplicationKey(
			publication.type,
			resourceId,
			occurrence
		),
	};
}

function deduplicationKey(...parts: readonly string[]): string {
	return parts.join(WEBHOOK_DEDUPLICATION_SEPARATOR);
}
