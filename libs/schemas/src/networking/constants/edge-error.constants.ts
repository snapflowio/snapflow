/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export const EDGE_ERROR_HEADER = 'x-snapflow-edge-error';

export const EdgeErrorCode = {
	ROUTE_NOT_FOUND: 'route_not_found',
	HOST_NOT_RUNNING: 'host_not_running',
	SERVICE_STOPPED: 'service_stopped',
	NO_READY_BACKEND: 'no_ready_backend',
	EDGE_DRAINING: 'edge_draining',
	RATE_LIMITED: 'rate_limited',
	CAPACITY_LIMITED: 'capacity_limited',
	PROTECTED_ACCESS_REQUIRED: 'protected_access_required',
	ORIGIN_REJECTED: 'origin_rejected',
	CLIENT_REQUEST_STALLED: 'client_request_stalled',
	UPSTREAM_UNAVAILABLE: 'upstream_unavailable',
	TARGET_UNAVAILABLE: 'target_unavailable',
	TARGET_CAPACITY: 'target_capacity',
	REDIRECT_INVALID: 'redirect_invalid',
	BASIC_AUTH_REQUIRED: 'basic_auth_required',
	REQUEST_TOO_LARGE: 'request_too_large',
} as const;
export type EdgeErrorCode = (typeof EdgeErrorCode)[keyof typeof EdgeErrorCode];
