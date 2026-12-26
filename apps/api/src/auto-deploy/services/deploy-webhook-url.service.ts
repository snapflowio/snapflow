/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { API_GLOBAL_PREFIX } from '../../common/constants/api-path.constants';
import { TypedConfigService } from '../../config/services/typed-config.service';
import type { Service } from '../../service/entities/service.entity';
import { DEPLOY_WEBHOOK_PATH } from '../constants/auto-deploy-route.constants';

@Injectable()
export class DeployWebhookUrlService {
	private readonly baseUrl: string;

	constructor(config: TypedConfigService) {
		this.baseUrl = `${config.getOrThrow('authBaseUrl')}/${API_GLOBAL_PREFIX}/${DEPLOY_WEBHOOK_PATH}`;
	}

	of({ refreshToken }: Service): string {
		return `${this.baseUrl}/${refreshToken}`;
	}
}
