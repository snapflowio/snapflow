/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { BUILD_PROVENANCE } from '../../config/constants/build-provenance.constants';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { AvailableInMaintenance } from '../../settings/guards/maintenance.guard';

const DEPLOYMENT_APPLICATION = 'api';

const RELEASE_METADATA = {
	application: DEPLOYMENT_APPLICATION,
	release: BUILD_PROVENANCE.version,
	revision: BUILD_PROVENANCE.sourceRevision,
} as const;

@Controller('health')
@ApiTags(OpenApiTag.HEALTH)
@AvailableInMaintenance()
export class HealthController {
	@Get()
	@PublicEndpoint()
	@SkipThrottle({ [RateLimitThrottler.ANONYMOUS]: true })
	live() {
		return { status: 'ok', ...RELEASE_METADATA };
	}
}
