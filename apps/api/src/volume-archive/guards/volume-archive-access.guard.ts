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
import { VolumeArchive } from '../entities/volume-archive.entity';
import { VOLUME_ARCHIVE_ERRORS } from '../exceptions/volume-archive.exception';

@Injectable()
export class VolumeArchiveAccessGuard extends ServiceChildAccessGuard {
	protected readonly entity = VolumeArchive;
	protected readonly param = 'volumeArchiveId';

	protected notFound(): NotFoundException {
		return VOLUME_ARCHIVE_ERRORS.notFound();
	}
}
