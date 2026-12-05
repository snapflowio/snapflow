/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Injectable,
	StandardSchemaSerializerInterceptor,
} from '@nestjs/common';
import * as z from 'zod';

@Injectable()
export class ContractSerializerInterceptor extends StandardSchemaSerializerInterceptor {
	override async transformToPlain(
		...[plainOrClass, schema, validateOptions]: Parameters<
			StandardSchemaSerializerInterceptor['transformToPlain']
		>
	) {
		if (!plainOrClass) {
			return plainOrClass;
		}
		const result = await schema['~standard'].validate(
			plainOrClass,
			validateOptions
		);
		if (result.issues) {
			throw new Error(`Serialization failed:\n${z.prettifyError(result)}`);
		}
		return result.value;
	}
}
