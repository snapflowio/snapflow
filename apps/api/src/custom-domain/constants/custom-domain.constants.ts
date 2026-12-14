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
} from '@snapflow/schemas/common/constants/time.constants';

export const CLOUDFLARE_WEBHOOK_AUTH_HEADER = 'cf-webhook-auth';

export const CUSTOM_DOMAIN_OWNERSHIP_DAYS = 2;

export const CUSTOM_DOMAIN_VERIFICATION_DAYS = 7;

export const CUSTOM_DOMAIN_LIMITS = {
	perOrganization: 200,
	unverifiedPerOrganization: 25,
} as const;

export const CUSTOM_DOMAIN_VERIFICATION_EXPIRED =
	'The domain was not verified in time and was released; add it again once its DNS records are in place';

export const CUSTOM_DOMAIN_OWNERSHIP_RECORD = {
	namePrefix: '_snapflow-challenge.',
	valuePrefix: 'snapflow-domain-verification=',
} as const;

export const CUSTOM_DOMAIN_OWNERSHIP_PENDING =
	'Waiting for the ownership TXT record; publish it so Snapflow can verify that you control this domain';

export const CUSTOM_DOMAIN_OWNED_ELSEWHERE =
	'This domain is attached to another Snapflow organization. Remove it there first, then this claim is verified on the next check';

export const CUSTOM_DOMAIN_DNS_TRIES = 2;

export const CUSTOM_DOMAIN_RECONCILER = {
	expression: CronExpression.EVERY_30_SECONDS,
	name: 'reconcile-cloudflare-custom-domains',
	lockKey: 'reconcile-cloudflare-custom-domains',
	lockTtlSeconds: 5 * SECONDS_PER_MINUTE,
	batchSize: 50,
	validatingRefreshMilliseconds: MILLISECONDS_PER_MINUTE,
	refreshMilliseconds: 5 * MILLISECONDS_PER_MINUTE,
} as const;
