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
import {
	type ParseEntry,
	parse as parseShellQuote,
	quote as quoteShell,
} from 'shell-quote';
import { SnapflowValidationError } from '../errors/snapflow-error';
import { type DockerignoreMatcher, dockerignoreMatcher } from './dockerignore';
import type { Context } from './image.types';
import { isWithinDirectory } from './local-path';

const LOCAL_SOURCE_INSTRUCTION = /^\s*(?:COPY|ADD)\s+(?!.*--from=)/i;
const INSTRUCTION_KEYWORD = /^\s*\S+\s*/;
const LEADING_FLAGS = /^(?:--\S+\s+)*/;
const LINE_CONTINUATION = /\\\s*$/;
const LINE_BREAK = /[\r\n]/;
const DOCKERFILE_SPECIAL_CHARACTERS = /[\\"$]/g;
const LINE_SEPARATOR = /\r?\n/;
const COMMENT_OR_BLANK_LINE = /^\s*(?:#.*)?$/;
const HEREDOC_MARKER = '<<';
const EXEC_FORM_START = '[';
const REMOTE_SOURCE = /^(?:[a-z][a-z\d+.-]*:\/\/|git@)/i;
const LEADING_SEPARATORS = /^[/\\]+/;
const VARIABLE_REFERENCE = /\$(?:[A-Za-z_]|\{)/;
const GLOB_OPERATOR = 'glob';
const DEBIAN_SLIM_SETUP_COMMANDS = [
	'RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y gcc gfortran build-essential',
	'RUN pip install --upgrade pip',
];

export function debianSlimDockerfile(pythonSeries: string): string {
	const commands = [
		`FROM python:${pythonSeries}-slim-bookworm`,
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

export function dockerfileQuote(
	value: string,
	lineBreakMessage: string
): string {
	if (LINE_BREAK.test(value)) {
		throw new SnapflowValidationError(lineBreakMessage);
	}
	return `"${value.replace(DOCKERFILE_SPECIAL_CHARACTERS, '\\$&')}"`;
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
	const sources = extractCopySources(dockerfileContent, pathPrefix);
	if (sources.length === 0) {
		return [];
	}
	const contextRoot = pathe.resolve(pathPrefix);
	return sources.map(([contextPath, originalPath]) => {
		let archivePath = contextPath;
		if (pathPrefix && !originalPath.startsWith(pathPrefix)) {
			archivePath = contextPath
				.substring(pathPrefix.length)
				.replace(LEADING_SEPARATORS, '');
		}
		return { sourcePath: contextPath, archivePath, contextRoot };
	});
}

interface BuildContextRoot {
	path: string;
	isIgnored: DockerignoreMatcher;
}

function isLocalCopyInstruction(line: string): boolean {
	return LOCAL_SOURCE_INSTRUCTION.test(line) && !line.includes(HEREDOC_MARKER);
}

function instructionLines(dockerfileContent: string): string[] {
	const instructions: string[] = [];
	let continued: string | undefined;
	for (const line of dockerfileContent.split(LINE_SEPARATOR)) {
		if (COMMENT_OR_BLANK_LINE.test(line)) {
			continue;
		}
		const joined = continued === undefined ? line : `${continued} ${line}`;
		if (LINE_CONTINUATION.test(joined)) {
			continued = joined.replace(LINE_CONTINUATION, '');
		} else {
			continued = undefined;
			instructions.push(joined);
		}
	}
	return continued === undefined ? instructions : [...instructions, continued];
}

function extractCopySources(
	dockerfileContent: string,
	pathPrefix: string
): [string, string][] {
	const sources: [string, string][] = [];
	let root: BuildContextRoot | undefined;

	for (const line of instructionLines(dockerfileContent)) {
		if (!isLocalCopyInstruction(line)) {
			continue;
		}
		root ??= {
			path: pathe.resolve(pathPrefix),
			isIgnored: dockerignoreMatcher(pathPrefix),
		};

		for (const source of copySources(line)) {
			const pattern = sourcePattern(root.path, pathPrefix, source, line);
			for (const match of matchingSources(root, pattern)) {
				sources.push([match, source]);
			}
		}
	}

	return sources;
}

function sourcePattern(
	contextRoot: string,
	pathPrefix: string,
	source: string,
	line: string
): string {
	if (VARIABLE_REFERENCE.test(source)) {
		throw new SnapflowValidationError(
			`"${line.trim()}" uses a build argument or environment variable in its source "${source}"; the SDK cannot resolve it, so use a literal path`
		);
	}
	if (
		pathe.isAbsolute(source) &&
		(!pathPrefix || isWithinDirectory(contextRoot, source))
	) {
		return source;
	}
	const pattern = pathe.join(pathPrefix, source);
	if (!isWithinDirectory(contextRoot, pattern)) {
		throw new SnapflowValidationError(
			`"${line.trim()}" copies "${source}", which is outside the build context ${contextRoot}`
		);
	}
	return pattern;
}

function matchingSources(
	{ isIgnored }: BuildContextRoot,
	pattern: string
): string[] {
	if (!fastGlob.isDynamicPattern(pattern)) {
		return isIgnored(pattern) ? [] : [pattern];
	}
	const matches = fastGlob
		.sync([pattern], {
			dot: true,
			onlyFiles: false,
			followSymbolicLinks: false,
		})
		.filter((match) => !isIgnored(match));
	return matches.length > 0 ? matches : [pattern];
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
		parseShellQuote(parts, keepVariableReference).flatMap(shellWord)
	);
}

function keepVariableReference(name: string): string {
	return `\${${name}}`;
}

function shellWord(entry: ParseEntry): string[] {
	if (typeof entry === 'string') {
		return [entry];
	}
	return 'op' in entry && entry.op === GLOB_OPERATOR ? [entry.pattern] : [];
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
