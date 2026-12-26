/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ArgumentsHost,
	Catch,
	type ExceptionFilter,
	Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { classifyException } from '../../common/utils/error/classify-exception.util';
import { GIT_PROVIDER_SETTINGS } from '../constants/git-provider.constants';
import { GitProviderUrlService } from '../services/git-provider-url.service';

@Catch()
export class GitProviderCallbackFilter implements ExceptionFilter {
	private readonly logger = new Logger(GitProviderCallbackFilter.name);

	constructor(private readonly urls: GitProviderUrlService) {}

	catch(thrown: unknown, host: ArgumentsHost): void {
		const { body, log } = classifyException(thrown);
		if (log) this.logger[log.level](log.payload);
		host
			.switchToHttp()
			.getResponse<Response>()
			.redirect(
				this.urls.settings({ [GIT_PROVIDER_SETTINGS.ERROR_PARAM]: body.code })
			);
	}
}
