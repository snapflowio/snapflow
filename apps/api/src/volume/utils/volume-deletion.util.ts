/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addMinutes } from '../../common/utils/time.util';
import { VOLUME_DELETION } from '../constants/volume.constants';
import type { Volume } from '../entities/volume.entity';
import { VolumeState } from '../enums/volume-state.enum';

export function scheduleDeletionRetry(
	volume: Volume,
	reason: string,
	failedAt: Date
): void {
	volume.state = VolumeState.PENDING_DELETE;
	volume.errorReason = reason;
	volume.deletionRetryAt = addMinutes(failedAt, VOLUME_DELETION.RETRY_MINUTES);
}

export function markVolumeDeleted(volume: Volume): void {
	volume.state = VolumeState.DELETED;
	volume.errorReason = null;
	volume.deletionRetryAt = null;
	volume.activeAttachmentId = null;
	volume.activeMachineId = null;
	volume.fencingToken = null;
}
