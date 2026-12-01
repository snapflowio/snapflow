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

import fastGlob from 'fast-glob';
import * as pathe from 'pathe';
import { parse as parseShellQuote, quote as quoteShell } from 'shell-quote';
import type { Context } from '../image.types.js';

const LOCAL_SOURCE_INSTRUCTION = /^\s*(?:COPY|ADD)\s+(?!.*--from=)/i;
const INSTRUCTION_KEYWORD = /^\s*\S+\s*/;
const LEADING_FLAGS = /^(?:--\S+\s+)*/;
const LINE_CONTINUATION = /\\\r?\n/g;
const LINE_SEPARATOR = /\r?\n/;
const HEREDOC_MARKER = '<<';
const COMMENT_MARKER = '#';
const EXEC_FORM_START = '[';
const REMOTE_SOURCE = /^(?:[a-z][a-z\d+.-]*:\/\/|git@)/i;
const LEADING_SEPARATORS = /^[/\\]+/;
const DEBIAN_SLIM_SETUP_COMMANDS = [
	'RUN apt-get update',
	'RUN apt-get install -y gcc gfortran build-essential',
	'RUN pip install --upgrade pip',
	"RUN echo 'debconf debconf/frontend select Noninteractive' | debconf-set-selections",
];

export function debianSlimDockerfile(pythonVersion: string): string {
	const commands = [
		`FROM python:${pythonVersion}-slim-bookworm`,
		...DEBIAN_SLIM_SETUP_COMMANDS,
	];
	return `${commands.join('\n')}\n`;
}

export function formatRunCommand(command: string | string[]): string {
	if (!Array.isArray(command)) {
		return command;
	}
	return quoteShell(command);
}

export function isStringList(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((x) => typeof x === 'string');
}

export function toExecForm(args: string[]): string {
	return args.map((arg) => JSON.stringify(arg)).join(', ');
}

export function collectCopyContexts(
	dockerfileContent: string,
	pathPrefix: string
): Context[] {
	return extractCopySources(dockerfileContent, pathPrefix).map(
		([contextPath, originalPath]) => {
			let archivePath = contextPath;
			if (pathPrefix && !originalPath.startsWith(pathPrefix)) {
				archivePath = contextPath
					.substring(pathPrefix.length)
					.replace(LEADING_SEPARATORS, '');
			}
			return { sourcePath: contextPath, archivePath };
		}
	);
}

function isLocalCopyInstruction(line: string): boolean {
	const trimmed = line.trim();
	if (!trimmed || trimmed.startsWith(COMMENT_MARKER)) {
		return false;
	}
	return LOCAL_SOURCE_INSTRUCTION.test(line) && !line.includes(HEREDOC_MARKER);
}

function extractCopySources(
	dockerfileContent: string,
	pathPrefix: string
): [string, string][] {
	const sources: [string, string][] = [];
	const lines = dockerfileContent
		.replace(LINE_CONTINUATION, ' ')
		.split(LINE_SEPARATOR);

	for (const line of lines) {
		if (!isLocalCopyInstruction(line)) {
			continue;
		}

		for (const source of copySources(line)) {
			const fullPathPattern = pathe.isAbsolute(source)
				? source
				: pathe.join(pathPrefix, source);

			const matchingFiles: string[] = fastGlob.sync([fullPathPattern], {
				dot: true,
			});
			if (matchingFiles.length === 0) {
				sources.push([fullPathPattern, source]);
			}
			for (const matchingFile of matchingFiles) {
				sources.push([matchingFile, source]);
			}
		}
	}

	return sources;
}

function copySources(line: string): string[] {
	const args = copyArguments(
		line.replace(INSTRUCTION_KEYWORD, '').replace(LEADING_FLAGS, '').trim()
	);
	return args.slice(0, -1).filter((source) => !REMOTE_SOURCE.test(source));
}

function copyArguments(parts: string): string[] {
	return (
		(parts.startsWith(EXEC_FORM_START) && parseExecForm(parts)) ||
		parseShellQuote(parts).filter((x): x is string => typeof x === 'string')
	);
}

function parseExecForm(parts: string): string[] | null {
	let parsed: unknown;
	try {
		parsed = JSON.parse(parts);
	} catch (error) {
		if (error instanceof SyntaxError) {
			return null;
		}
		throw error;
	}
	return isStringList(parsed) ? parsed : null;
}
