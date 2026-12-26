/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum AutoDeployErrorCode {
	WEBHOOK_NOT_FOUND = 'deploy_webhook_not_found',
	PAYLOAD_INVALID = 'deploy_webhook_payload_invalid',
	PAYLOAD_TOO_LARGE = 'deploy_webhook_payload_too_large',
	SIGNATURE_INVALID = 'deploy_webhook_signature_invalid',
	NO_TAGGED_SERVICES = 'auto_deploy_no_tagged_services',
	TOO_MANY_TAGGED_SERVICES = 'auto_deploy_too_many_tagged_services',
}
