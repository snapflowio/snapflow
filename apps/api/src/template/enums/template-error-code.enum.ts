/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum TemplateErrorCode {
	NOT_FOUND = 'template_not_found',
	VERSION_NOT_FOUND = 'template_version_not_found',
	UNAVAILABLE = 'template_unavailable',
	INPUTS_INVALID = 'template_inputs_invalid',
	RESOURCES_INVALID = 'template_resources_invalid',
	VALUE_UNRESOLVED = 'template_value_unresolved',
	LICENCE_NOT_ACCEPTED = 'template_licence_not_accepted',
	VOLUMES_INVALID = 'template_volumes_invalid',
	UPGRADE_INCOMPATIBLE = 'template_upgrade_incompatible',
	DEPLOYMENT_NOT_FOUND = 'template_deployment_not_found',
	DEPLOYMENT_STATE_INVALID = 'template_deployment_state_invalid',
	DEPLOYMENT_UP_TO_DATE = 'template_deployment_up_to_date',
	DEPLOYMENT_VERSION_CHANGED = 'template_deployment_version_changed',
	DEPLOYMENT_NO_PREVIOUS_VERSION = 'template_deployment_no_previous_version',
	DEPLOYMENT_SLUG_UNAVAILABLE = 'template_deployment_slug_unavailable',
	ENV_INVALID = 'template_env_invalid',
	PUBLIC_PORTS_INVALID = 'template_public_ports_invalid',
	PUBLIC_PORT_UNAVAILABLE = 'template_public_port_unavailable',
}
