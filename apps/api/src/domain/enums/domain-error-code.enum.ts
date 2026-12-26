/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum DomainErrorCode {
	NOT_FOUND = 'domain_not_found',
	HOST_INVALID = 'domain_host_invalid',
	HOST_RESERVED = 'domain_host_reserved',
	APEX_NOT_SUPPORTED = 'domain_apex_not_supported',
	GENERATED_HOST_MISMATCH = 'domain_generated_host_mismatch',
	ROUTE_TAKEN = 'domain_route_taken',
	TOO_MANY_DOMAINS = 'domain_too_many',
	LIMIT_REACHED = 'domain_limit_reached',
	CUSTOM_HOSTS_UNAVAILABLE = 'domain_custom_hosts_unavailable',
	PATH_INVALID = 'domain_path_invalid',
	ROUTING_TIMEOUT = 'domain_routing_timeout',
}
