/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineAbuseFindingDto } from '../dto/machine-abuse-report.dto';
import type { AbuseSignalKind } from '../enums/abuse-signal-kind.enum';

type AbuseFindingRecord = Omit<MachineAbuseFindingDto, 'kind'> & {
	activeSince: string;
	lastSeenAt: string;
};

export type AbuseFindings = Partial<
	Record<AbuseSignalKind, AbuseFindingRecord>
>;
