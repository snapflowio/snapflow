/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const CLOUDFLARE_WEBHOOK_AUTH_HEADER = 'cf-webhook-auth';

export const DOMAIN_ORGANIZATION_LIMITS = {
	customHosts: 200,
	unverifiedCustomHosts: 25,
} as const;

export const DOMAIN_OWNERSHIP_RECORD = {
	namePrefix: '_snapflow-challenge.',
	valuePrefix: 'snapflow-domain-verification=',
} as const;

export const DOMAIN_DNS_TRIES = 2;

export const DOMAIN_ORIGIN_HOSTNAME = {
	separator: ':',
	hexLength: 32,
} as const;

export const DOMAIN_EXPOSURE_NAME = {
	domainPrefix: 'domain-',
	portPrefix: 'port-',
	idLength: 12,
} as const;

export const DOMAIN_MESSAGES_API = {
	ownershipPending:
		'Waiting for the ownership TXT record; publish it so Snapflow can verify that you control this domain',
	ownedElsewhere:
		'This host and path already route to another service. Remove it there first, then this domain is verified on the next check',
	ownershipLost:
		'Another organization proved that it controls this host, and the ownership TXT record of this domain is gone. Publish the record again to take the host back',
	customHostsUnavailable: `Custom domains are not available right now. Try again later; if it keeps happening, contact ${SUPPORT_EMAIL}.`,
} as const;

export const DOMAIN_VERIFIER = {
	expression: CronExpression.EVERY_30_SECONDS,
	name: 'verify-domains',
	lockTtlSeconds: 5 * SECONDS_PER_MINUTE,
	batchSize: 50,
	concurrency: 10,
	validatingRefreshMilliseconds: MILLISECONDS_PER_MINUTE,
	refreshMilliseconds: 5 * MILLISECONDS_PER_MINUTE,
	maximumRefreshMilliseconds: 6 * MILLISECONDS_PER_HOUR,
	refreshesPerAge: 60,
} as const;

export const DOMAIN_ROUTING_SWEEP = {
	expression: CronExpression.EVERY_30_SECONDS,
	name: 'sweep-service-routes',
	lockTtlSeconds: 5 * SECONDS_PER_MINUTE,
	batchSize: 100,
	fullSweepMilliseconds: 10 * MILLISECONDS_PER_MINUTE,
	overlapMilliseconds: MILLISECONDS_PER_MINUTE,
} as const;
