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

import {
	type TemplateManifest,
	templateManifestSchema,
} from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateBooleanInputName,
	TemplateDefinition,
	TemplateExposureDefinition,
	TemplateInputDefinition,
	TemplateLicenceDefinition,
	TemplateSource,
} from './template-definition.types.js';

export function defineTemplate<
	const Inputs extends readonly TemplateInputDefinition[],
	const Exposures extends readonly TemplateExposureDefinition<
		TemplateBooleanInputName<Inputs>
	>[],
	const Licences extends readonly TemplateLicenceDefinition[],
>(definition: TemplateDefinition<Inputs, Exposures, Licences>): TemplateSource {
	return definition;
}

export function parseTemplateCatalog(
	sources: readonly TemplateSource[]
): TemplateManifest[] {
	return sources.map((source) => templateManifestSchema.parse(source));
}
