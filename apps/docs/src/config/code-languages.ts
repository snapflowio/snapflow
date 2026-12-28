/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const CODE_LANGUAGES = [
	{
		id: 'typescript',
		label: 'TypeScript',
		extension: '.ts',
		highlight: 'ts',
		required: true,
	},
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number];
export type CodeLanguageId = CodeLanguage['id'];

export const SHELL_SNIPPETS = [
	{ extension: '.sh', highlight: 'sh' },
	{ extension: '.ps1', highlight: 'powershell' },
] as const;

export type ShellSnippet = (typeof SHELL_SNIPPETS)[number];

export const OUTPUT_SNIPPET = {
	extension: '.output.txt',
	highlight: 'text',
	title: 'Output',
} as const;

export const CODE_SYNC_KEY = 'lang';
export const LANGUAGE_QUERY_PARAMETER = 'lang';
export const SYNCED_TABS_STORAGE_PREFIX = 'starlight-synced-tabs__';
