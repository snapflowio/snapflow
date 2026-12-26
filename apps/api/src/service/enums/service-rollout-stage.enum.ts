/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum ServiceRolloutStage {
	STARTING = 'starting',
	ROUTED = 'routed',
	RESTORING = 'restoring',
	COMPLETED = 'completed',
	FAILED = 'failed',
}

export const UNFINISHED_ROLLOUT_STAGES = [
	ServiceRolloutStage.STARTING,
	ServiceRolloutStage.ROUTED,
	ServiceRolloutStage.RESTORING,
] as const;

export function isRolloutUnfinished(stage: ServiceRolloutStage): boolean {
	return UNFINISHED_ROLLOUT_STAGES.some((unfinished) => unfinished === stage);
}
