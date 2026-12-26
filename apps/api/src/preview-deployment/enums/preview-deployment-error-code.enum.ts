/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum PreviewDeploymentErrorCode {
	NOT_FOUND = 'preview_deployment_not_found',
	SOURCE_CHANGED = 'preview_deployment_source_changed',
	REMOVED = 'preview_deployment_removed',
	ROUTING_TIMEOUT = 'preview_deployment_routing_timeout',
}
