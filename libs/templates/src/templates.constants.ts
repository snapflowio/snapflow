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

export const TEMPLATE_PACKAGE_LAYOUT = {
	catalogDirectory: 'catalog',
	sharedImagesDirectory: 'images',
	imageDirectory: 'image',
	generatedDirectory: 'src/generated',
	manifestFile: 'manifest.ts',
	iconFile: 'icon.svg',
	dockerfile: 'Dockerfile',
} as const;

export const TEMPLATE_GENERATED_FILES = {
	catalog: 'template-catalog.json',
	index: 'template-index.json',
	manifestJsonSchema: 'template-manifest.schema.json',
} as const;

export const TEMPLATE_VERSION_KEY_HASH = {
	algorithm: 'SHA-256',
	recordSeparator: '\n',
	fieldSeparator: '\u0000',
} as const;

export const TEMPLATE_ICON_LIMITS = {
	maximumBytes: 32 * 1024,
} as const;

export const TEMPLATE_ICON_RASTER = {
	element: 'image',
	dataUriPattern: /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/,
} as const;

export const TEMPLATE_ICON_ELEMENTS = [
	'svg',
	'g',
	'defs',
	'title',
	'desc',
	'path',
	'rect',
	'circle',
	'ellipse',
	'line',
	'polyline',
	'polygon',
	'linearGradient',
	'radialGradient',
	'stop',
	'clipPath',
	'mask',
	'pattern',
	'symbol',
	'use',
	TEMPLATE_ICON_RASTER.element,
] as const;

export const TEMPLATE_ICON_FORBIDDEN_ATTRIBUTE_PATTERN = /^on/i;

export const TEMPLATE_ICON_REFERENCE_ATTRIBUTES = [
	'href',
	'xlink:href',
] as const;

export const TEMPLATE_ICON_LOCAL_REFERENCE_PREFIX = '#';

export const TEMPLATE_ICON_FORBIDDEN_VALUE_PATTERN =
	/javascript:|data:|url\(\s*['"]?(?!#)|@import|expression\(/i;

export const TEMPLATE_ICON_XML_DECLARATION = 'xml';

export const TEMPLATE_JSON_INDENT = '\t';

export const MINECRAFT_LEGAL_NOTICE =
	'NOT AN OFFICIAL MINECRAFT SERVICE. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.';
