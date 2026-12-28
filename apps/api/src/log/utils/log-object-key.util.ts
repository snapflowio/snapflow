/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LOG_CHUNK_OBJECT_SUFFIX,
	LOG_OBJECT_KEY_PREFIX,
} from '../constants/log.constants';
import type { LogSource } from '../types/log-source.types';

export interface LogChunkKeyParts {
	source: LogSource;
	container: string;
	stream: string;
	seqFrom: number;
	seqTo: number;
}

export function logChunkObjectKey(parts: LogChunkKeyParts): string {
	const { source, container, stream, seqFrom, seqTo } = parts;
	return [
		LOG_OBJECT_KEY_PREFIX,
		source.kind,
		source.id,
		container,
		stream,
		`${seqFrom}-${seqTo}${LOG_CHUNK_OBJECT_SUFFIX}`,
	].join('/');
}
