/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type NotFoundException } from '@nestjs/common';
import { ServiceChildAccessGuard } from '../../service/guards/service-child-access.guard';
import { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PREVIEW_DEPLOYMENT_ERRORS } from '../exceptions/preview-deployment.exception';

@Injectable()
export class PreviewDeploymentAccessGuard extends ServiceChildAccessGuard {
	protected readonly entity = PreviewDeployment;
	protected readonly param = 'previewId';

	protected notFound(): NotFoundException {
		return PREVIEW_DEPLOYMENT_ERRORS.notFound();
	}
}
