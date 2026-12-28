/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import type { LOG_BUDGET } from '../constants/log.constants';

export interface LogSource {
	kind: LogSourceKind;
	id: string;
}

export interface DatedLogSource extends LogSource {
	lastAt: Date;
}

export type BudgetedLogSourceKind = keyof typeof LOG_BUDGET.DAILY_BYTES;

export interface OrganizationLogSource extends LogSource {
	kind: BudgetedLogSourceKind;
	organizationId: string;
	serviceId?: string;
	sandboxId?: string;
}

export interface PlatformLogSource extends LogSource {
	kind: LogSourceKind.BUILD;
	organizationId: null;
}

export type AuthorizedLogSource = OrganizationLogSource | PlatformLogSource;
