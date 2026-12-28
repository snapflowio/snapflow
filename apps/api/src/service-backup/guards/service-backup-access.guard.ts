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
import { ServiceBackup } from '../entities/service-backup.entity';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';

@Injectable()
export class ServiceBackupAccessGuard extends ServiceChildAccessGuard {
	protected readonly entity = ServiceBackup;
	protected readonly param = 'backupId';

	protected notFound(): NotFoundException {
		return SERVICE_BACKUP_ERRORS.notFound();
	}
}
