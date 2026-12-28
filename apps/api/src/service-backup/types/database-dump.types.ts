/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	DatabaseCommand,
	DatabaseSecrets,
	DatabaseVersion,
} from '../../database/types/database-engine.types';
import type { DumpFormat } from '../enums/dump-format.enum';

export interface DumpTarget {
	databaseName: string;
	databaseUser: string;
	secrets: DatabaseSecrets;
}

export interface DumpRestore extends DumpTarget {
	format: DumpFormat;
	replaceExisting: boolean;
	grantAccess: boolean;
}

export interface DumpContent {
	start: Buffer;
	end: Buffer | null;
}

export interface DumpHeader {
	format: DumpFormat;
	version: DatabaseVersion | null;
}

export interface InspectedDump extends DumpHeader {
	compressed: boolean;
}

export interface DatabaseDumpDefinition {
	readonly label: string;
	readonly extension: string;
	readonly nativeFormat: DumpFormat;
	readonly comparesMinorVersion: boolean;
	readonly failedRestoreNote: string;
	dump(target: DumpTarget): DatabaseCommand;
	restore(restore: DumpRestore): DatabaseCommand;
	readHeader(content: DumpContent): DumpHeader;
}
