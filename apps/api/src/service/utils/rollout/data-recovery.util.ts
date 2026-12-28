/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HttpException } from '@nestjs/common';
import type { Volume } from '../../../volume/entities/volume.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';

export function dataWaitsForMachine({
	backupArtifactId,
	lastBackupAt,
}: Pick<Volume, 'backupArtifactId' | 'lastBackupAt'>): HttpException {
	return backupArtifactId && lastBackupAt
		? SERVICE_ERRORS.dataBackupOutdated(lastBackupAt)
		: SERVICE_ERRORS.dataNotBackedUp();
}
