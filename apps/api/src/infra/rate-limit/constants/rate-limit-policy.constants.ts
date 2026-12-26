/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { API_KEY_HEADER } from '../../../auth/constants/api-key.constants';
import { AUTH_SESSION_COOKIE } from '../../../auth/constants/auth-security.constants';
import { EDGE_SESSION_HEADER } from '../../../networking/constants/edge.constants';

export const RateLimitThrottler = {
	ANONYMOUS: 'anonymous',
	AUTHENTICATED: 'authenticated',
	SANDBOX_CREATE: 'sandbox-create',
	SANDBOX_LIFECYCLE: 'sandbox-lifecycle',
	MACHINE_REGISTER: 'machine-register',
	EDGE_ENROLLMENT: 'edge-enrollment',
	EDGE_SESSION: 'edge-session',
	CREDENTIALS: 'credentials',
	WEBHOOKS: 'webhooks',
	CHAIN_RPC: 'chain-rpc',
	CHAIN_RPC_HEAVY: 'chain-rpc-heavy',
	CHAIN_RPC_HEAVY_PLATFORM: 'chain-rpc-heavy-platform',
	BILLING_DOCUMENTS: 'billing-documents',
	ABUSE_REPORTS: 'abuse-reports',
	CONSUMER_LINKS: 'consumer-links',
	OBJECT_STORAGE_UPLOADS: 'object-storage-uploads',
	DEPLOY_WEBHOOK_ADDRESS: 'deploy-webhook-address',
	DEPLOY_WEBHOOK_TARGET: 'deploy-webhook-target',
	DOMAIN_VALIDATION: 'domain-validation',
	INVITATION_EMAILS: 'invitation-emails',
} as const;

export type RateLimitThrottler =
	(typeof RateLimitThrottler)[keyof typeof RateLimitThrottler];

export const RATE_LIMIT_POLICY = {
	throttlers: {
		[RateLimitThrottler.ANONYMOUS]: { ttlSeconds: 60, limit: 120 },
		[RateLimitThrottler.AUTHENTICATED]: { ttlSeconds: 60, limit: 600 },
		[RateLimitThrottler.SANDBOX_CREATE]: { ttlSeconds: 60, limit: 30 },
		[RateLimitThrottler.SANDBOX_LIFECYCLE]: { ttlSeconds: 60, limit: 120 },
		[RateLimitThrottler.MACHINE_REGISTER]: { ttlSeconds: 60, limit: 10 },
		[RateLimitThrottler.EDGE_ENROLLMENT]: { ttlSeconds: 60, limit: 10 },
		[RateLimitThrottler.EDGE_SESSION]: { ttlSeconds: 60, limit: 20 },
		[RateLimitThrottler.CREDENTIALS]: { ttlSeconds: 60, limit: 60 },
		[RateLimitThrottler.WEBHOOKS]: { ttlSeconds: 60, limit: 60 },
		[RateLimitThrottler.CHAIN_RPC]: { ttlSeconds: 60, limit: 300 },
		[RateLimitThrottler.CHAIN_RPC_HEAVY]: { ttlSeconds: 60, limit: 120 },
		[RateLimitThrottler.CHAIN_RPC_HEAVY_PLATFORM]: {
			ttlSeconds: 60,
			limit: 2_400,
		},
		[RateLimitThrottler.BILLING_DOCUMENTS]: { ttlSeconds: 60, limit: 30 },
		[RateLimitThrottler.ABUSE_REPORTS]: { ttlSeconds: 3_600, limit: 10 },
		[RateLimitThrottler.CONSUMER_LINKS]: { ttlSeconds: 3_600, limit: 20 },
		[RateLimitThrottler.OBJECT_STORAGE_UPLOADS]: { ttlSeconds: 60, limit: 30 },
		[RateLimitThrottler.DEPLOY_WEBHOOK_ADDRESS]: { ttlSeconds: 60, limit: 600 },
		[RateLimitThrottler.DEPLOY_WEBHOOK_TARGET]: { ttlSeconds: 60, limit: 120 },
		[RateLimitThrottler.DOMAIN_VALIDATION]: { ttlSeconds: 60, limit: 30 },
		[RateLimitThrottler.INVITATION_EMAILS]: { ttlSeconds: 3_600, limit: 30 },
	},
	failedAuthentication: { ttlSeconds: 60, limit: 30 },
} as const satisfies {
	throttlers: Record<RateLimitThrottler, { ttlSeconds: number; limit: number }>;
	failedAuthentication: { ttlSeconds: number; limit: number };
};

export const FAILED_AUTHENTICATION_KEY_PREFIX = 'failed-authentication:';

export const PROVEN_CREDENTIAL = {
	keyPrefix: 'proven-credential:',
	value: '1',
	ttlSeconds: SECONDS_PER_HOUR,
	digestAlgorithm: 'sha256',
	digestEncoding: 'base64url',
	headers: [API_KEY_HEADER, EDGE_SESSION_HEADER.id, EDGE_SESSION_HEADER.token],
	sessionCookies: Object.values(AUTH_SESSION_COOKIE),
} as const;
