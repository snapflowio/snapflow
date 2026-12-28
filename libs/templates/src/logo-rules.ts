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

import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { imageDimensionsFromData } from 'image-dimensions';
import { parser as saxParser } from 'sax';
import {
	LOGO_ASPECT_RATIO,
	LOGO_MIN_RASTER_SIDE_PIXELS,
	SVG_LOGO,
} from './template.constants';

interface LogoSize {
	width: number;
	height: number;
}

interface LogoInspection {
	size: LogoSize | null;
	problems: string[];
}

const LOGO_PROBLEMS = {
	UNSUPPORTED: 'is not a supported image format',
	NOT_SVG: 'is not an SVG document',
	NO_VIEW_BOX: 'has no valid viewBox',
	SCRIPT: 'contains a script',
	EVENT_HANDLER: 'has an event handler attribute',
	EXTERNAL_REFERENCE: 'references an external resource',
	ENTITY: 'declares XML entities',
} as const;

function localName(name: string): string {
	return name.slice(name.lastIndexOf(':') + 1);
}

function referencesExternalCss(css: string): boolean {
	if (SVG_LOGO.CSS_IMPORT_PATTERN.test(css)) return true;
	return [...css.matchAll(SVG_LOGO.CSS_URL_PATTERN)].some(
		([, , target]) => !SVG_LOGO.LOCAL_REFERENCE_PATTERN.test(target ?? '')
	);
}

function viewBoxSize(viewBox: string | undefined): LogoSize | null {
	const values = viewBox?.trim().split(SVG_LOGO.VIEW_BOX_SEPARATOR).map(Number);
	if (values?.length !== SVG_LOGO.VIEW_BOX_VALUES) return null;
	const [, , width = 0, height = 0] = values;
	return width > 0 && height > 0 ? { width, height } : null;
}

function attributeProblems(attributes: Record<string, string>): string[] {
	return Object.entries(attributes).flatMap(([attribute, value]) => {
		const key = localName(attribute);
		const isExternalLink =
			key === SVG_LOGO.LINK_ATTRIBUTE &&
			!SVG_LOGO.LOCAL_REFERENCE_PATTERN.test(value);
		return [
			...(SVG_LOGO.EVENT_HANDLER_PATTERN.test(key)
				? [LOGO_PROBLEMS.EVENT_HANDLER]
				: []),
			...(isExternalLink || referencesExternalCss(value)
				? [LOGO_PROBLEMS.EXTERNAL_REFERENCE]
				: []),
		];
	});
}

const STRICT = true;

function inspectSvg(text: string): LogoInspection {
	const parser = saxParser(STRICT, { strictEntities: true });
	const problems = new Set<string>();
	let size: LogoSize | null = null;
	let isRoot = true;
	let inStyle = false;
	const checkCss = (css: string) => {
		if (referencesExternalCss(css))
			problems.add(LOGO_PROBLEMS.EXTERNAL_REFERENCE);
	};
	parser.onerror = (error) => {
		throw error;
	};
	parser.ondoctype = (doctype) => {
		if (SVG_LOGO.ENTITY_PATTERN.test(doctype))
			problems.add(LOGO_PROBLEMS.ENTITY);
	};
	parser.onprocessinginstruction = ({ name }) => {
		if (name === SVG_LOGO.STYLESHEET_INSTRUCTION) {
			problems.add(LOGO_PROBLEMS.EXTERNAL_REFERENCE);
		}
	};
	parser.onopentag = (tag) => {
		const name = localName(tag.name);
		if (isRoot) {
			isRoot = false;
			if (name !== SVG_LOGO.ROOT_ELEMENT) problems.add(LOGO_PROBLEMS.NOT_SVG);
			size = viewBoxSize(tag.attributes[SVG_LOGO.VIEW_BOX_ATTRIBUTE]);
			if (!size) problems.add(LOGO_PROBLEMS.NO_VIEW_BOX);
		}
		if (name === SVG_LOGO.SCRIPT_ELEMENT) problems.add(LOGO_PROBLEMS.SCRIPT);
		inStyle = name === SVG_LOGO.STYLE_ELEMENT;
		for (const problem of attributeProblems(tag.attributes)) {
			problems.add(problem);
		}
	};
	parser.ontext = (text) => {
		if (inStyle) checkCss(text);
	};
	parser.oncdata = (text) => {
		if (inStyle) checkCss(text);
	};
	parser.onclosetag = () => {
		inStyle = false;
	};
	parser.write(text).close();
	return { size, problems: [...problems] };
}

function sizeProblems(size: LogoSize, isSvg: boolean): string[] {
	const problems: string[] = [];
	const ratio = size.width / size.height;
	if (ratio < LOGO_ASPECT_RATIO.MIN || ratio > LOGO_ASPECT_RATIO.MAX) {
		problems.push(
			`has aspect ratio ${ratio.toFixed(2)}, outside ${LOGO_ASPECT_RATIO.MIN} to ${LOGO_ASPECT_RATIO.MAX}`
		);
	}
	const shortSide = Math.min(size.width, size.height);
	if (!isSvg && shortSide < LOGO_MIN_RASTER_SIDE_PIXELS) {
		problems.push(
			`is ${size.width}x${size.height} pixels, below ${LOGO_MIN_RASTER_SIDE_PIXELS} pixels on the short side`
		);
	}
	return problems;
}

async function inspectLogo(
	path: string,
	isSvg: boolean
): Promise<LogoInspection> {
	const data = await readFile(path);
	if (isSvg) return inspectSvg(data.toString('utf8'));
	const size = imageDimensionsFromData(data);
	return size
		? { size, problems: [] }
		: { size: null, problems: [LOGO_PROBLEMS.UNSUPPORTED] };
}

export async function logoProblems(
	id: string,
	file: string,
	path: string
): Promise<string[]> {
	const isSvg = extname(path).toLowerCase() === SVG_LOGO.EXTENSION;
	try {
		const { size, problems } = await inspectLogo(path, isSvg);
		const all = size ? [...problems, ...sizeProblems(size, isSvg)] : problems;
		return all.map((problem) => `${id}/${file}: logo ${problem}`);
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		return [`${id}/${file}: logo cannot be read: ${reason}`];
	}
}
