/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum DeploymentErrorCode {
	NOT_FOUND = 'deployment_not_found',
	NOT_QUEUED = 'deployment_not_queued',
	NOT_RUNNING = 'deployment_not_running',
	STILL_ACTIVE = 'deployment_still_active',
	QUEUE_FULL = 'deployment_queue_full',
	ROLLBACK_NOT_FOUND = 'rollback_not_found',
	ROLLBACK_CONTEXT_NOT_FOUND = 'rollback_context_not_found',
	ROLLBACK_OUTDATED = 'rollback_outdated',
	ROLLBACK_IMAGE_MISSING = 'rollback_image_missing',
}
