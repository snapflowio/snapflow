/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

/// <reference types="cloudflare-turnstile" />
/// <reference types="unplugin-icons/types/svelte" />

declare global {
	namespace App {
		interface Error {
			details?: string;
			unreachable?: boolean;
		}

		interface PageState {
			adminOrganizationId?: string;
			adminUserId?: string;
			billingChargeId?: string;
			billingStatementMonth?: string;
		}
	}
}

export {};
