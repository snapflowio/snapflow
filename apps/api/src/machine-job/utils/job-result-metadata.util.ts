/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type DescMessage,
	fromJsonString,
	type MessageShape,
} from '@bufbuild/protobuf';
import { assertValidMachineMessage } from '../../machine/utils/proto/machine-message.util';
import type { Job } from '../entities/job.entity';

export function validJobResult<Desc extends DescMessage>(
	job: Pick<Job, 'resultMetadata'>,
	schema: Desc
): MessageShape<Desc> | null {
	if (!job.resultMetadata) return null;
	try {
		const result = fromJsonString(schema, job.resultMetadata);
		assertValidMachineMessage(schema, result);
		return result;
	} catch {
		return null;
	}
}

export function isJsonText(value: string): boolean {
	try {
		const parsed: unknown = JSON.parse(value);
		return typeof parsed === 'object' && parsed !== null;
	} catch {
		return false;
	}
}
