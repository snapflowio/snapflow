/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '../../common/constants/time.constants';

export const CLOUDFLARE_WEBHOOK_AUTH_HEADER = 'cf-webhook-auth';

export const CUSTOM_DOMAIN_VERIFICATION_DAYS = 7;

export const CUSTOM_DOMAIN_VERIFICATION_EXPIRED = `The domain was not verified within ${CUSTOM_DOMAIN_VERIFICATION_DAYS} days and was released; add it again once its DNS records are in place`;

export const CUSTOM_DOMAIN_RECONCILER = {
	expression: CronExpression.EVERY_30_SECONDS,
	name: 'reconcile-cloudflare-custom-domains',
	lockKey: 'reconcile-cloudflare-custom-domains',
	lockTtlSeconds: 5 * SECONDS_PER_MINUTE,
	batchSize: 50,
	refreshMilliseconds: 5 * MILLISECONDS_PER_MINUTE,
} as const;
