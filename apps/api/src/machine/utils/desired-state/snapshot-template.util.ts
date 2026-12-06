/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Snapshot } from '../../../snapshot/entities/snapshot.entity';
import type { TemplatePreparation } from '../../dto/contract/desired-snapshot.dto';

export function snapshotTemplatePreparation(
	snapshot: Pick<Snapshot, 'cpu' | 'mem' | 'disk'>
): TemplatePreparation {
	return {
		cpuQuota: snapshot.cpu,
		memoryQuota: snapshot.mem,
		storageQuota: snapshot.disk,
		capabilities: [],
	};
}
