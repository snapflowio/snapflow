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

import { type CustomPlugin, optimize, type XastElement } from 'svgo';
import {
	TEMPLATE_ICON_ELEMENTS,
	TEMPLATE_ICON_FORBIDDEN_ATTRIBUTE_PATTERN,
	TEMPLATE_ICON_FORBIDDEN_VALUE_PATTERN,
	TEMPLATE_ICON_LIMITS,
	TEMPLATE_ICON_LOCAL_REFERENCE_PREFIX,
	TEMPLATE_ICON_RASTER,
	TEMPLATE_ICON_REFERENCE_ATTRIBUTES,
	TEMPLATE_ICON_XML_DECLARATION,
} from './templates.constants.js';

const ICON_CHECK_PLUGIN = 'snapflow-icon-check';
const ROOT_ELEMENT = 'svg';
const VIEW_BOX_ATTRIBUTE = 'viewBox';

const allowedElements: ReadonlySet<string> = new Set(TEMPLATE_ICON_ELEMENTS);
const referenceAttributes: ReadonlySet<string> = new Set(
	TEMPLATE_ICON_REFERENCE_ATTRIBUTES
);

function isEmbeddedRaster(
	element: XastElement,
	attribute: string,
	value: string
): boolean {
	return (
		element.name === TEMPLATE_ICON_RASTER.element &&
		referenceAttributes.has(attribute) &&
		TEMPLATE_ICON_RASTER.dataUriPattern.test(value)
	);
}

function elementProblems(element: XastElement): string[] {
	const problems: string[] = [];
	if (!allowedElements.has(element.name)) {
		problems.push(`element <${element.name}> is not allowed`);
	}
	for (const [name, value] of Object.entries(element.attributes)) {
		if (TEMPLATE_ICON_FORBIDDEN_ATTRIBUTE_PATTERN.test(name)) {
			problems.push(`event handler attribute ${name} is not allowed`);
		}
		if (isEmbeddedRaster(element, name, value)) {
			continue;
		}
		if (
			referenceAttributes.has(name) &&
			!value.startsWith(TEMPLATE_ICON_LOCAL_REFERENCE_PREFIX)
		) {
			problems.push(`${name} may only reference an element in the icon`);
		}
		if (TEMPLATE_ICON_FORBIDDEN_VALUE_PATTERN.test(value)) {
			problems.push(`attribute ${name} holds an external or script reference`);
		}
	}
	return problems;
}

export function findTemplateIconProblems(svg: string): string[] {
	const problems: string[] = [];
	if (Buffer.byteLength(svg) > TEMPLATE_ICON_LIMITS.maximumBytes) {
		problems.push(
			`icon is larger than ${TEMPLATE_ICON_LIMITS.maximumBytes} bytes`
		);
	}
	const plugin: CustomPlugin = {
		name: ICON_CHECK_PLUGIN,
		fn: (root) => {
			const roots = root.children.filter((child) => child.type === 'element');
			const [svgRoot] = roots;
			if (roots.length !== 1 || svgRoot?.name !== ROOT_ELEMENT) {
				problems.push('the document must have a single <svg> root');
			} else if (svgRoot.attributes[VIEW_BOX_ATTRIBUTE] === undefined) {
				problems.push('the <svg> root needs a viewBox');
			}
			return {
				doctype: { enter: () => void problems.push('DOCTYPE is not allowed') },
				cdata: { enter: () => void problems.push('CDATA is not allowed') },
				instruction: {
					enter: (node) => {
						if (node.name !== TEMPLATE_ICON_XML_DECLARATION) {
							problems.push(
								`processing instruction ${node.name} is not allowed`
							);
						}
					},
				},
				element: {
					enter: (node) => void problems.push(...elementProblems(node)),
				},
			};
		},
	};
	try {
		optimize(svg, { plugins: [plugin] });
	} catch (error) {
		problems.push(
			`icon is not well-formed XML: ${error instanceof Error ? error.message : String(error)}`
		);
	}
	return problems;
}
