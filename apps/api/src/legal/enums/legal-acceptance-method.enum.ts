/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const LegalAcceptanceMethod = {
	FIRST_USE_GATE: 'first_use_gate',
	UPDATE_GATE: 'update_gate',
	HOST_LISTING: 'host_listing',
	FIRST_FUNDING: 'first_funding',
	STAFF_RECORDED: 'staff_recorded',
	IMPORTED: 'imported',
	AUTO_TOP_UP_SETUP: 'auto_top_up_setup',
	TERMINATION_FUNCTION: 'termination_function',
} as const;

export type LegalAcceptanceMethod =
	(typeof LegalAcceptanceMethod)[keyof typeof LegalAcceptanceMethod];
