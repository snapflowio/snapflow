/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util.js';
import { templateOutputKindSchema } from '../enums/template-output-kind.enum.js';
import {
	templateIdentifierSchema,
	templateLabelSchema,
} from './template-fields.schema.js';
import { templateValueSourceSchema } from './template-value-source.schema.js';

export const templateOutputSchema = contract(
	'TemplateOutput',
	z.strictObject({
		id: templateIdentifierSchema,
		label: templateLabelSchema,
		kind: templateOutputKindSchema,
		value: templateValueSourceSchema,
		copyable: z.boolean(),
	})
);

export type TemplateOutput = z.output<typeof templateOutputSchema>;
