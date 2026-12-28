/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { WEBHOOK_ENDPOINT_LIMITS } from '@snapflow/schemas/webhook/constants/webhook.constants';

export const WEBHOOK_LIMITS = {
	...WEBHOOK_ENDPOINT_LIMITS,
	ENDPOINTS_PER_ORGANIZATION: 50,
	SECRET_BYTES: 24,
} as const;

export const WEBHOOK_SECRET_ROTATION_GRACE_SECONDS = SECONDS_PER_DAY;
export const WEBHOOK_SECRET_VERSION_INITIAL = 1;

export const WEBHOOK_CONTENT_TYPE = 'application/json';
export const WEBHOOK_USER_AGENT = 'Snapflow-Webhooks/1.0';

export const WEBHOOK_PROBLEM_CODE = {
	ENDPOINT_NOT_FOUND: 'webhook_endpoint_not_found',
	DELIVERY_NOT_FOUND: 'webhook_delivery_not_found',
	ENDPOINT_LIMIT_REACHED: 'webhook_endpoint_limit_reached',
	ENDPOINT_DISABLED: 'webhook_endpoint_disabled',
	DELIVERY_IN_FLIGHT: 'webhook_delivery_in_flight',
	URL_REJECTED: 'webhook_url_rejected',
} as const;
