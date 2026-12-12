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

import { TEMPLATE_EXPOSURE_FIELD } from '../enums/template-exposure-field.enum.js';
import { TEMPLATE_EXPOSURE_PUBLISH } from '../enums/template-exposure-publish.enum.js';
import { TEMPLATE_INPUT_KIND } from '../enums/template-input-kind.enum.js';
import { TEMPLATE_OUTPUT_KIND } from '../enums/template-output-kind.enum.js';
import { TEMPLATE_VALUE_SOURCE_KIND } from '../enums/template-value-source-kind.enum.js';
import type { TemplateInput } from '../schemas/template-input.schema.js';
import type { TemplateManifestFields } from '../schemas/template-manifest-fields.schema.js';
import { isTemplateLayer4Exposure } from './check-template-exposures.util.js';
import {
	isTemplateConfidentialInput,
	templateInputsByName,
} from './template-input.util.js';
import {
	reportDuplicates,
	type TemplateIssueReporter,
} from './template-issue.util.js';
import {
	listTemplateValueSourceUses,
	TEMPLATE_VALUE_SOURCE_LOCATION,
	type TemplateValueSourceUse,
} from './template-value-source.util.js';

type ValueSourceManifest = Pick<
	TemplateManifestFields,
	'inputs' | 'exposures' | 'licences' | 'runtime' | 'outputs'
>;

interface ReferenceTargets {
	readonly manifest: ValueSourceManifest;
	readonly inputs: ReadonlyMap<string, TemplateInput>;
	readonly report: TemplateIssueReporter;
}

function checkInputUse(
	targets: ReferenceTargets,
	use: TemplateValueSourceUse,
	name: string
): void {
	const input = targets.inputs.get(name);
	if (input === undefined) {
		targets.report(use.path, `Unknown input "${name}"`);
		return;
	}
	if (!isTemplateConfidentialInput(input)) return;
	const wholeEnv =
		use.whole && use.location === TEMPLATE_VALUE_SOURCE_LOCATION.ENV;
	const credential =
		use.whole &&
		use.outputKind === TEMPLATE_OUTPUT_KIND.CREDENTIAL &&
		input.reveal;
	if (!(wholeEnv || credential)) {
		targets.report(
			use.path,
			`Secret input "${name}" may only be a whole environment value or a revealed credential output`
		);
	}
}

function checkExposureUse(
	targets: ReferenceTargets,
	use: TemplateValueSourceUse,
	name: string,
	field: string
): void {
	const exposure = targets.manifest.exposures.find(
		(candidate) => candidate.name === name
	);
	if (exposure === undefined) {
		targets.report(use.path, `Unknown exposure "${name}"`);
		return;
	}
	if (exposure.publish === TEMPLATE_EXPOSURE_PUBLISH.NEVER) {
		targets.report(use.path, `Exposure "${name}" is never published`);
	}
	if (isTemplateLayer4Exposure(exposure)) {
		if (!exposure.reservePort) {
			targets.report(
				use.path,
				`Exposure "${name}" needs reservePort to be referenced`
			);
		}
		return;
	}
	if (field === TEMPLATE_EXPOSURE_FIELD.PUBLIC_PORT) {
		targets.report(use.path, 'HTTP exposures have no public port');
	}
}

function checkUse(
	targets: ReferenceTargets,
	use: TemplateValueSourceUse
): void {
	const { source } = use;
	switch (source.kind) {
		case TEMPLATE_VALUE_SOURCE_KIND.INPUT:
			checkInputUse(targets, use, source.input);
			return;
		case TEMPLATE_VALUE_SOURCE_KIND.SWITCH:
			if (
				targets.inputs.get(source.input)?.kind !== TEMPLATE_INPUT_KIND.BOOLEAN
			) {
				targets.report(
					use.path,
					`A switch needs a boolean input; "${source.input}" is not one`
				);
			}
			return;
		case TEMPLATE_VALUE_SOURCE_KIND.EXPOSURE:
			checkExposureUse(targets, use, source.exposure, source.field);
			return;
		case TEMPLATE_VALUE_SOURCE_KIND.LICENCE: {
			const licence = targets.manifest.licences.find(
				(candidate) => candidate.id === source.licence
			);
			if (!licence?.acceptance.required) {
				targets.report(
					use.path,
					`Licence "${source.licence}" must exist and require acceptance`
				);
			}
			return;
		}
		case TEMPLATE_VALUE_SOURCE_KIND.LITERAL:
		case TEMPLATE_VALUE_SOURCE_KIND.PLATFORM:
		case TEMPLATE_VALUE_SOURCE_KIND.MEMORY:
			return;
	}
}

function checkCredentialOutputs(
	manifest: ValueSourceManifest,
	inputs: ReadonlyMap<string, TemplateInput>,
	report: TemplateIssueReporter
): void {
	manifest.outputs.forEach((output, index) => {
		if (output.kind !== TEMPLATE_OUTPUT_KIND.CREDENTIAL) return;
		const { value } = output;
		const input =
			value.kind === TEMPLATE_VALUE_SOURCE_KIND.INPUT
				? inputs.get(value.input)
				: undefined;
		if (
			input === undefined ||
			!isTemplateConfidentialInput(input) ||
			!input.reveal
		) {
			report(
				['outputs', index, 'value'],
				'A credential output must be a revealed secret or generated input'
			);
		}
	});
}

export function checkTemplateValueSources(
	manifest: ValueSourceManifest,
	report: TemplateIssueReporter
): void {
	const inputs = templateInputsByName(manifest.inputs);
	const targets: ReferenceTargets = { manifest, inputs, report };
	for (const use of listTemplateValueSourceUses(manifest)) {
		checkUse(targets, use);
	}
	reportDuplicates(
		manifest.outputs,
		(output) => output.id,
		(index) => ['outputs', index, 'id'],
		report,
		'output'
	);
	checkCredentialOutputs(manifest, inputs, report);
}
