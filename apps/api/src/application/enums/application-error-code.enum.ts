/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum ApplicationErrorCode {
	NOT_FOUND = 'application_not_found',
	SOURCE_NOT_DEPLOYABLE = 'application_source_not_deployable',
	BUILD_SETTINGS_INVALID = 'application_build_settings_invalid',
	DOCKERFILE_CHANGED = 'application_dockerfile_changed',
	DROP_NOT_UPLOADED = 'application_drop_not_uploaded',
	DROP_TOO_LARGE = 'application_drop_too_large',
	DROP_NOT_ZIP = 'application_drop_not_zip',
}
