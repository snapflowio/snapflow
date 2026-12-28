/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EnvironmentSummary } from '@snapflow/api-client';

export const EnvironmentModalMode = {
	Create: 'create',
	Edit: 'edit',
	Duplicate: 'duplicate',
} as const;

export type EnvironmentModalMode =
	(typeof EnvironmentModalMode)[keyof typeof EnvironmentModalMode];

export type EnvironmentModalState =
	| { mode: typeof EnvironmentModalMode.Create }
	| { mode: typeof EnvironmentModalMode.Edit; environment: EnvironmentSummary }
	| {
			mode: typeof EnvironmentModalMode.Duplicate;
			environment: EnvironmentSummary;
			name: string;
	  };
