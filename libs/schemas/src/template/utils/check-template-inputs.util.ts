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

import { TEMPLATE_NO_GPU } from '../constants/template.constants.js';
import { TEMPLATE_GPU_MODE } from '../enums/template-gpu-mode.enum.js';
import { TEMPLATE_INPUT_KIND } from '../enums/template-input-kind.enum.js';
import type {
	TemplateEnumInput,
	TemplateInput,
	TemplateNumberInput,
	TemplateSecretInput,
	TemplateTextInput,
} from '../schemas/template-input.schema.js';
import type { TemplateManifestFields } from '../schemas/template-manifest-fields.schema.js';
import { templateTextPattern } from './template-input.util.js';
import {
	reportDuplicates,
	type TemplateIssuePath,
	type TemplateIssueReporter,
} from './template-issue.util.js';

function checkTextInput(
	input: TemplateTextInput,
	path: TemplateIssuePath,
	report: TemplateIssueReporter
): void {
	if (input.minLength > input.maxLength) {
		report([...path, 'minLength'], 'minLength must not exceed maxLength');
	}
	let pattern: RegExp | undefined;
	if (input.pattern !== undefined) {
		try {
			pattern = templateTextPattern(input.pattern);
		} catch (error) {
			report(
				[...path, 'pattern', 'source'],
				`Invalid regular expression: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
	if (input.default === undefined) return;
	if (
		input.default.length < input.minLength ||
		input.default.length > input.maxLength
	) {
		report([...path, 'default'], 'The default violates the length limits');
	}
	if (pattern !== undefined && !pattern.test(input.default)) {
		report([...path, 'default'], 'The default does not match the pattern');
	}
}

function checkNumberInput(
	input: TemplateNumberInput,
	path: TemplateIssuePath,
	report: TemplateIssueReporter
): void {
	if (input.minimum > input.maximum) {
		report([...path, 'minimum'], 'minimum must not exceed maximum');
	}
	if (input.default < input.minimum || input.default > input.maximum) {
		report(
			[...path, 'default'],
			'The default must lie within minimum and maximum'
		);
	}
}

function checkEnumInput(
	input: TemplateEnumInput,
	path: TemplateIssuePath,
	hasGpu: boolean,
	report: TemplateIssueReporter
): void {
	if (
		input.default !== undefined &&
		!input.options.some((option) => option.value === input.default)
	) {
		report([...path, 'default'], 'The default must be one of the options');
	}
	input.options.forEach((option, index) => {
		if (option.requires?.gpuMemoryGiB !== undefined && !hasGpu) {
			report(
				[...path, 'options', index, 'requires', 'gpuMemoryGiB'],
				'An option can only require GPU memory when resources.gpu allows a GPU'
			);
		}
	});
}

function checkSecretInput(
	input: TemplateSecretInput,
	path: TemplateIssuePath,
	report: TemplateIssueReporter
): void {
	if (input.minLength > input.maxLength) {
		report([...path, 'minLength'], 'minLength must not exceed maxLength');
	}
}

function checkInput(
	input: TemplateInput,
	path: TemplateIssuePath,
	hasGpu: boolean,
	report: TemplateIssueReporter
): void {
	switch (input.kind) {
		case TEMPLATE_INPUT_KIND.TEXT:
			checkTextInput(input, path, report);
			return;
		case TEMPLATE_INPUT_KIND.NUMBER:
			checkNumberInput(input, path, report);
			return;
		case TEMPLATE_INPUT_KIND.ENUM:
			checkEnumInput(input, path, hasGpu, report);
			return;
		case TEMPLATE_INPUT_KIND.SECRET:
			checkSecretInput(input, path, report);
			return;
		case TEMPLATE_INPUT_KIND.BOOLEAN:
		case TEMPLATE_INPUT_KIND.GENERATED:
			return;
	}
}

function hasGpuEnablingOption(inputs: readonly TemplateInput[]): boolean {
	return inputs.some(
		(input) =>
			input.kind === TEMPLATE_INPUT_KIND.ENUM &&
			input.options.some(
				(option) => option.requires?.gpuMemoryGiB !== undefined
			)
	);
}

export function checkTemplateInputs(
	manifest: Pick<TemplateManifestFields, 'inputs' | 'resources'>,
	report: TemplateIssueReporter
): void {
	const { gpu } = manifest.resources;
	const hasGpu = gpu !== TEMPLATE_NO_GPU;
	reportDuplicates(
		manifest.inputs,
		(input) => input.name,
		(index) => ['inputs', index, 'name'],
		report,
		'input'
	);
	manifest.inputs.forEach((input, index) => {
		checkInput(input, ['inputs', index], hasGpu, report);
	});
	if (
		gpu !== TEMPLATE_NO_GPU &&
		gpu.mode === TEMPLATE_GPU_MODE.OPTIONAL &&
		!hasGpuEnablingOption(manifest.inputs)
	) {
		report(
			['resources', 'gpu', 'mode'],
			'An optional GPU needs an enum option that requires gpuMemoryGiB to switch it on'
		);
	}
}
