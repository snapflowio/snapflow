/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type NotFoundException } from '@nestjs/common';
import { ServicePort } from '../entities/service-port.entity';
import { SERVICE_ERRORS } from '../exceptions/service-rule.exception';
import { ServiceChildAccessGuard } from './service-child-access.guard';

@Injectable()
export class ServicePortAccessGuard extends ServiceChildAccessGuard {
	protected readonly entity = ServicePort;
	protected readonly param = 'portId';

	protected notFound(): NotFoundException {
		return SERVICE_ERRORS.portNotFound();
	}
}
