/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addSeconds } from '../../common/utils/time.util';
import type { Machine } from '../../machine/entities/machine.entity';
import { lastHealthySql } from '../../machine/queries/lost-machine.query';

const ACCEPTED_BACKUP_INTERVALS = 2;

export function acceptedBackupLagSeconds(intervalSeconds: number): number {
	return ACCEPTED_BACKUP_INTERVALS * intervalSeconds;
}

export function backupTrailsMachine(
	completedAt: Date | null,
	{ lastHealthyAt, createdAt }: Pick<Machine, 'lastHealthyAt' | 'createdAt'>,
	intervalSeconds: number
): boolean {
	return (
		completedAt === null ||
		addSeconds(completedAt, acceptedBackupLagSeconds(intervalSeconds)) <
			(lastHealthyAt ?? createdAt)
	);
}

export function backupTrailsMachineSql(
	volume: string,
	machine: string,
	acceptedLagSeconds: string
): string {
	return `(${volume}."backupArtifactId" IS NULL OR ${volume}."lastBackupAt" IS NULL
		OR ${volume}."lastBackupAt" + make_interval(secs => ${acceptedLagSeconds}) < ${lastHealthySql(machine)})`;
}
