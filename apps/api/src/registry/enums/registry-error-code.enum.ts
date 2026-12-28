/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum RegistryErrorCode {
	NOT_FOUND = 'registry_not_found',
	LIMIT_REACHED = 'registry_limit_reached',
	UNAVAILABLE = 'registry_unavailable',
	ROLE_VERIFICATION_UNAVAILABLE = 'registry_role_verification_unavailable',
	PASSWORD_REQUIRED = 'registry_password_required',
	LOGIN_FAILED = 'registry_login_failed',
}
