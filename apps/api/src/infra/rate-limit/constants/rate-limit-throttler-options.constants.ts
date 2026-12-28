/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ThrottlerOptions } from '@nestjs/throttler';
import { deployWebhookTracker } from '../../../auto-deploy/utils/deploy-webhook-tracker.util';
import { CHAIN_RPC_PLATFORM_TRACKER } from '../../../settlement/constants/chain-rpc.constants';
import { isLightChainRpcRequest } from '../../../settlement/utils/chain-rpc-request.util';
import { RateLimitThrottler } from './rate-limit-policy.constants';

export const RATE_LIMIT_THROTTLER_OPTIONS: Partial<
	Record<RateLimitThrottler, Pick<ThrottlerOptions, 'skipIf' | 'getTracker'>>
> = {
	[RateLimitThrottler.CHAIN_RPC_HEAVY]: { skipIf: isLightChainRpcRequest },
	[RateLimitThrottler.CHAIN_RPC_HEAVY_PLATFORM]: {
		skipIf: isLightChainRpcRequest,
		getTracker: () => CHAIN_RPC_PLATFORM_TRACKER,
	},
	[RateLimitThrottler.DEPLOY_WEBHOOK_TARGET]: {
		getTracker: deployWebhookTracker,
	},
};
