/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { canonicalJsonDigest } from '../../common/utils/canonical-json.util';
import { ResourceShape } from '../../common/values/resource-shape.value';
import type { Workload } from '../../workload/entities/workload.entity';

export type FingerprintedWorkload = Pick<
	Workload,
	| 'snapshot'
	| 'sourceImage'
	| 'mode'
	| 'capabilities'
	| 'cpu'
	| 'mem'
	| 'disk'
	| 'gpu'
>;

export function workloadFingerprint(workload: FingerprintedWorkload): string {
	return `sha256:${canonicalJsonDigest({
		snapshot: workload.snapshot ?? workload.sourceImage ?? null,
		mode: workload.mode,
		capabilities: [...new Set(workload.capabilities)].sort(),
		...ResourceShape.fromSandbox(workload),
	})}`;
}
