/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const CONSUMER_DECLARATION_MESSAGE =
	'Say who is paying first: choose personal use or business and your country in the billing details';

export const IMMEDIATE_PERFORMANCE_MESSAGE =
	'As a consumer in the EU, EEA, UK or Switzerland, ask Snapflow to start the service at once before the first funding or deploy (accept immediate_performance_request with the current consumer information version)';

export const LEGAL_EMAIL_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
	dateStyle: 'long',
	timeStyle: 'long',
	timeZone: 'UTC',
});
