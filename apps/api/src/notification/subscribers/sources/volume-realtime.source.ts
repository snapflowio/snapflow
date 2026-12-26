/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { toVolumeDto } from '../../../volume/dto/volume.dto';
import { Volume } from '../../../volume/entities/volume.entity';
import { VolumeState } from '../../../volume/enums/volume-state.enum';
import {
	enumGuard,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

const isVolumeState = enumGuard(VolumeState);

export const volumeRealtimeSource = outboxSource(Volume, {
	created: (volume) => ({
		topic: REALTIME_TOPIC.VOLUME_CREATED,
		volume: toVolumeDto(volume),
	}),
	updated: {
		state: (volume, previous) =>
			isVolumeState(previous)
				? {
						topic: REALTIME_TOPIC.VOLUME_STATE_UPDATED,
						volume: toVolumeDto(volume),
						oldState: previous,
						newState: volume.state,
					}
				: null,
		lastUsedAt: (volume) => ({
			topic: REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED,
			volume: toVolumeDto(volume),
		}),
	},
});
