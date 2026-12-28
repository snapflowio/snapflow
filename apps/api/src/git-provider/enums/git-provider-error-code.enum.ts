/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum GitProviderErrorCode {
	NOT_FOUND = 'git_provider_not_found',
	LIMIT_REACHED = 'git_provider_limit_reached',
	IN_USE = 'git_provider_in_use',
	FORBIDDEN = 'git_provider_forbidden',
	UNSUPPORTED_CHANGE = 'git_provider_unsupported_change',
	WORKSPACE_REQUIRED = 'git_provider_workspace_required',
	NOT_CONNECTED = 'git_provider_not_connected',
	BUSY = 'git_provider_busy',
	STATE_INVALID = 'git_provider_state_invalid',
	ORGANIZATION_CHANGED = 'git_provider_organization_changed',
	AUTHORIZATION_DENIED = 'git_provider_authorization_denied',
	AUTHORIZATION_FAILED = 'git_provider_authorization_failed',
	INSTALLATION_INVALID = 'git_provider_installation_invalid',
	ACCESS_REFUSED = 'git_access_refused',
	REQUEST_FAILED = 'git_request_failed',
	REPOSITORY_NOT_FOUND = 'git_repository_not_found',
	BRANCH_NOT_FOUND = 'git_branch_not_found',
	SSH_KEY_REQUIRED = 'git_ssh_key_required',
}
