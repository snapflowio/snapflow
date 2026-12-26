/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { errorMessage } from '../../common/utils/error/error.util';
import type { OutboxHttpResponse } from '../../infra/outbox/services/outbox-http-client.service';
import { storableText } from '../../infra/outbox/utils/storable-text.util';
import {
	DELIVERY_ERROR_MAX_LENGTH,
	DELIVERY_RESPONSE_EXCERPT_LENGTH,
	DELIVERY_RETRY_DELAYS_SECONDS,
	DELIVERY_RETRY_JITTER_RATIO,
} from '../constants/delivery.constants';
import { DeliveryStatus } from '../enums/delivery-status.enum';
import { PermanentDeliveryError } from '../exceptions/permanent-delivery.exception';
import type { DeliveryResult } from '../types/delivery.types';

export const DELIVERED: DeliveryResult = {
	succeeded: true,
	retryable: false,
	responseStatus: null,
	responseBody: null,
	error: null,
};

export function httpDeliveryResult(
	{ succeeded, status, body }: OutboxHttpResponse,
	permanentStatuses: ReadonlySet<number> = new Set()
): DeliveryResult {
	return {
		succeeded,
		retryable: !permanentStatuses.has(status),
		responseStatus: status,
		responseBody: storableText(body),
		error: null,
	};
}

export function failedDeliveryResult(error: unknown): DeliveryResult {
	return {
		succeeded: false,
		retryable: !(error instanceof PermanentDeliveryError),
		responseStatus: null,
		responseBody: null,
		error: storableText(errorMessage(error)).slice(
			0,
			DELIVERY_ERROR_MAX_LENGTH
		),
	};
}

export function deliveryFailureReason({
	error,
	responseStatus,
	responseBody,
}: DeliveryResult): string {
	if (error) return error;
	const excerpt = (responseBody ?? '').slice(
		0,
		DELIVERY_RESPONSE_EXCERPT_LENGTH
	);
	return `The receiver answered HTTP ${responseStatus} ${excerpt}`.trim();
}

export function nextRetryDelaySeconds(
	{ succeeded, retryable }: DeliveryResult,
	attempts: number,
	maximumAttempts: number
): number | undefined {
	const delay = DELIVERY_RETRY_DELAYS_SECONDS[attempts - 1];
	if (
		succeeded ||
		!retryable ||
		attempts >= maximumAttempts ||
		delay === undefined
	) {
		return undefined;
	}
	return Math.round(delay * (1 + Math.random() * DELIVERY_RETRY_JITTER_RATIO));
}

export function settledDeliveryStatus(
	{ succeeded }: DeliveryResult,
	retryDelaySeconds: number | undefined
): DeliveryStatus {
	if (succeeded) return DeliveryStatus.SUCCEEDED;
	return retryDelaySeconds === undefined
		? DeliveryStatus.FAILED
		: DeliveryStatus.PENDING;
}
