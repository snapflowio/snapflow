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

export const IMMEDIATE_PERFORMANCE_REQUEST_TEXT =
	'I ask Snapflow to start providing the service immediately. I understand that if I withdraw within 14 days I pay for the service used until then, and that I lose my right of withdrawal for each part of the service once it has been fully provided.';

export const AUTO_TOP_UP_CONSENT_TEXT =
	'I agree that Snapflow moves the top-up amount from this wallet into my balance whenever the balance falls below the threshold, at most once per minimum interval, until I turn automatic top-up off.';

export const CANCELLATION_PAGE_PATH = '/cancel';

export const CANCELLATION_TOKEN_PARAMETER = 'token';

export const AUTO_TOP_UP_TURN_OFF_LINK = {
	DASHBOARD_PATH: 'auto-top-up/turn-off',
	TOKEN_PARAMETER: 'token',
} as const;
