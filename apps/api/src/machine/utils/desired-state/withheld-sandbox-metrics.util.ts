/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	METRIC_ATTRIBUTE,
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import type { DesiredSandboxWithheldReason } from '../../enums/desired-sandbox-withheld-reason.enum';

const withheldSandboxes = lazyInstrument((meter) =>
	meter.createCounter(METRIC_NAME.MACHINE_DESIRED_STATE_WITHHELD_SANDBOXES, {
		description:
			'Sandboxes left out of a built machine desired state, by reason',
		unit: METRIC_UNIT.SANDBOXES,
	})
);

export function countWithheldSandbox(
	reason: DesiredSandboxWithheldReason
): void {
	withheldSandboxes().add(1, { [METRIC_ATTRIBUTE.WITHHELD_REASON]: reason });
}
