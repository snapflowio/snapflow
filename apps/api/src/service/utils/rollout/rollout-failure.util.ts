/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { errorMessage } from '../../../common/utils/error/error.util';
import { SERVICE_ROLLOUT_MAXIMUM_RESTORES } from '../../constants/service.constants';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import { ServiceRolloutStage } from '../../enums/service-rollout-stage.enum';
import type { RolloutRun } from '../../types/service-rollout.types';

export function canRestoreAgain({
	stage,
	encryptedPrevious,
	recoveries,
}: ServiceRollout): boolean {
	return (
		stage === ServiceRolloutStage.RESTORING &&
		encryptedPrevious !== null &&
		recoveries < SERVICE_ROLLOUT_MAXIMUM_RESTORES
	);
}

export function failureOf({ signal }: RolloutRun, error: unknown): string {
	return errorMessage(signal.aborted ? signal.reason : error);
}
