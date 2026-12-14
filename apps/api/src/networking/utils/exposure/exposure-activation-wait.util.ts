/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import type { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { NETWORK_WAKE_TOPIC } from '../../constants/networking.constants';
import { PROTECTED_ACCESS } from '../../constants/protected-access.constants';

export async function waitForExposureActivation<Backend>(
	wakes: ControlWakeService,
	exposureId: string,
	findActive: () => Promise<Backend | null>,
	notReady: () => Error
): Promise<Backend> {
	const signal = scopedAbortSignal();
	const deadline =
		Date.now() + PROTECTED_ACCESS.backendActivationTimeoutMilliseconds;
	for (;;) {
		const wakeVersion = wakes.capture(
			NETWORK_WAKE_TOPIC.EXPOSURE_ACTIVATION,
			exposureId
		);
		const backend = await findActive();
		if (backend) return backend;
		const remaining = deadline - Date.now();
		if (remaining <= 0 || wakes.isStopping() || signal?.aborted) {
			throw notReady();
		}
		await wakes.waitForChange(
			NETWORK_WAKE_TOPIC.EXPOSURE_ACTIVATION,
			exposureId,
			wakeVersion,
			Math.min(
				remaining,
				PROTECTED_ACCESS.backendActivationRecheckMilliseconds
			),
			signal
		);
	}
}
