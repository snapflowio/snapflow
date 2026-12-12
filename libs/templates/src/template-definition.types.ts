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

import type { TEMPLATE_EXPOSURE_PUBLISH } from '@snapflow/schemas/template/enums/template-exposure-publish.enum';
import type { TEMPLATE_EXTERNAL_PROBE_KIND } from '@snapflow/schemas/template/enums/template-external-probe-kind.enum';
import type { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import type { TEMPLATE_OUTPUT_KIND } from '@snapflow/schemas/template/enums/template-output-kind.enum';
import type { TEMPLATE_VALUE_SOURCE_KIND } from '@snapflow/schemas/template/enums/template-value-source-kind.enum';
import type { TemplateManifestInput } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { templateScalarValueSourceSchema } from '@snapflow/schemas/template/schemas/template-value-source.schema';
import type * as z from 'zod';

type DeepReadonly<T> = T extends readonly (infer Item)[]
	? readonly DeepReadonly<Item>[]
	: T extends object
		? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
		: T;

export type TemplateSource = DeepReadonly<TemplateManifestInput>;

type InputSource = TemplateSource['inputs'][number];
type ExposureSource = TemplateSource['exposures'][number];
type LicenceSource = TemplateSource['licences'][number];
type OutputSource = TemplateSource['outputs'][number];
type ProbeSource = TemplateSource['externalProbe'];
type ScalarSource = DeepReadonly<
	z.input<typeof templateScalarValueSourceSchema>
>;

type Kind<Source, Value> = Extract<Source, { readonly kind: Value }>;
type Retarget<Source, Key extends PropertyKey, Target> = Source extends unknown
	? Omit<Source, Key> & { readonly [Field in Key]: Target }
	: never;

type SourceKind = typeof TEMPLATE_VALUE_SOURCE_KIND;
type InputKind = typeof TEMPLATE_INPUT_KIND;
type ConfidentialKind = InputKind['SECRET'] | InputKind['GENERATED'];

type InputsOf<Inputs extends readonly InputSource[]> = Inputs[number];
type PlainInputName<Inputs extends readonly InputSource[]> = Exclude<
	InputsOf<Inputs>,
	{ readonly kind: ConfidentialKind }
>['name'];
type BooleanInputName<Inputs extends readonly InputSource[]> = Kind<
	InputsOf<Inputs>,
	InputKind['BOOLEAN']
>['name'];
type ConfidentialInputName<Inputs extends readonly InputSource[]> = Kind<
	InputsOf<Inputs>,
	ConfidentialKind
>['name'];
type RevealedInputName<Inputs extends readonly InputSource[]> = Extract<
	InputsOf<Inputs>,
	{ readonly kind: ConfidentialKind; readonly reveal: true }
>['name'];

type InputReference<Name> = Retarget<
	Kind<ScalarSource, SourceKind['INPUT']>,
	'input',
	Name
>;

type TypedScalar<
	Inputs extends readonly InputSource[],
	ExposureName,
	LicenceId,
> =
	| Exclude<
			ScalarSource,
			{
				readonly kind:
					| SourceKind['INPUT']
					| SourceKind['SWITCH']
					| SourceKind['EXPOSURE']
					| SourceKind['LICENCE'];
			}
	  >
	| InputReference<PlainInputName<Inputs>>
	| Retarget<
			Kind<ScalarSource, SourceKind['SWITCH']>,
			'input',
			BooleanInputName<Inputs>
	  >
	| Retarget<
			Kind<ScalarSource, SourceKind['EXPOSURE']>,
			'exposure',
			ExposureName
	  >
	| Retarget<Kind<ScalarSource, SourceKind['LICENCE']>, 'licence', LicenceId>;

type TypedValue<
	Inputs extends readonly InputSource[],
	ExposureName,
	LicenceId,
> =
	| TypedScalar<Inputs, ExposureName, LicenceId>
	| {
			readonly kind: SourceKind['CONCAT'];
			readonly parts: readonly TypedScalar<Inputs, ExposureName, LicenceId>[];
	  };

export type TemplateExposureDefinition<BooleanName> = Retarget<
	ExposureSource,
	'publish',
	| (typeof TEMPLATE_EXPOSURE_PUBLISH)[keyof typeof TEMPLATE_EXPOSURE_PUBLISH]
	| { readonly input: BooleanName }
>;

type OutputKind = typeof TEMPLATE_OUTPUT_KIND;

type TypedOutput<
	Inputs extends readonly InputSource[],
	ExposureName,
	LicenceId,
> =
	| (Omit<OutputSource, 'kind' | 'value'> & {
			readonly kind: Exclude<
				OutputKind[keyof OutputKind],
				OutputKind['CREDENTIAL']
			>;
			readonly value: TypedValue<Inputs, ExposureName, LicenceId>;
	  })
	| (Omit<OutputSource, 'kind' | 'value'> & {
			readonly kind: OutputKind['CREDENTIAL'];
			readonly value: InputReference<RevealedInputName<Inputs>>;
	  });

type TypedProbe<ExposureName> =
	| Kind<ProbeSource, typeof TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE>
	| Retarget<
			Exclude<
				ProbeSource,
				{
					readonly kind: typeof TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE;
				}
			>,
			'exposure',
			ExposureName
	  >;

export type TemplateDefinition<
	Inputs extends readonly InputSource[],
	Exposures extends readonly TemplateExposureDefinition<
		BooleanInputName<Inputs>
	>[],
	Licences extends readonly LicenceSource[],
> = Omit<
	TemplateSource,
	'inputs' | 'exposures' | 'licences' | 'runtime' | 'outputs' | 'externalProbe'
> & {
	readonly inputs: Inputs;
	readonly exposures: Exposures;
	readonly licences: Licences;
	readonly runtime: {
		readonly env: {
			readonly [name: string]:
				| TypedValue<Inputs, Exposures[number]['name'], Licences[number]['id']>
				| InputReference<ConfidentialInputName<Inputs>>;
		};
		readonly command?: readonly TypedValue<
			Inputs,
			Exposures[number]['name'],
			Licences[number]['id']
		>[];
	};
	readonly outputs: readonly TypedOutput<
		Inputs,
		Exposures[number]['name'],
		Licences[number]['id']
	>[];
	readonly externalProbe: TypedProbe<Exposures[number]['name']>;
};

export type TemplateInputDefinition = InputSource;
export type TemplateLicenceDefinition = LicenceSource;
export type TemplateBooleanInputName<Inputs extends readonly InputSource[]> =
	BooleanInputName<Inputs>;
