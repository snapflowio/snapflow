/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createRegistry,
	type DescMessage,
	fromJsonString,
	type MessageShape,
	toJsonString,
} from '@bufbuild/protobuf';
import { createValidator } from '@bufbuild/protovalidate';
import { Logger } from '@nestjs/common';
import { file_machine_v1alpha1_rules } from '@snapflow/machine-proto';
import { InvalidMachineMessageError } from '../../exceptions/invalid-machine-message.exception';

const validator = createValidator({
	registry: createRegistry(file_machine_v1alpha1_rules),
});
const logger = new Logger('MachineMessageValidation');

export function assertValidMachineMessage<Desc extends DescMessage>(
	schema: Desc,
	message: MessageShape<Desc>
): void {
	const result = validator.validate(schema, message);
	if (result.kind === 'valid') return;
	const error = new InvalidMachineMessageError(schema.typeName, result.error);
	logger.error(error.message);
	throw error;
}

export function encodeMachineMessage<Desc extends DescMessage>(
	schema: Desc,
	message: MessageShape<Desc>
): string {
	assertValidMachineMessage(schema, message);
	return toJsonString(schema, message);
}

export function assertValidMachineJson<Desc extends DescMessage>(
	schema: Desc,
	json: string
): string {
	assertValidMachineMessage(schema, fromJsonString(schema, json));
	return json;
}
