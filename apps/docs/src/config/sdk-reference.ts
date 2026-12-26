/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { StarlightTypeDocOptions } from 'starlight-typedoc';

export const SDK_REFERENCE = {
	label: 'Generated signatures',
	output: 'sdk/generated',
	entryPoint: '../../libs/sdk-typescript/src/index.ts',
	tsconfig: '../../libs/sdk-typescript/tsconfig.json',
	groupOrder: ['Classes', '*'],
	workspaceRoot: '../..',
	sources: [
		'libs/*/src/**/*.ts',
		'libs/*/package.json',
		'libs/*/tsconfig.json',
		'tsconfig.base.json',
		'pnpm-lock.yaml',
	],
	cacheFile: '.sdk-reference.json',
} as const;

export const SDK_REFERENCE_OPTIONS: StarlightTypeDocOptions = {
	entryPoints: [SDK_REFERENCE.entryPoint],
	tsconfig: SDK_REFERENCE.tsconfig,
	output: SDK_REFERENCE.output,
	pagination: true,
	sidebar: { label: SDK_REFERENCE.label, collapsed: true },
	typeDoc: {
		excludePrivate: true,
		excludeProtected: true,
		excludeInternal: true,
		excludeExternals: true,
		entryFileName: 'index',
		groupOrder: [...SDK_REFERENCE.groupOrder],
		parametersFormat: 'table',
		interfacePropertiesFormat: 'table',
		useCodeBlocks: true,
	},
};
