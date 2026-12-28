/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { resolve } from 'node:path';
import ts from 'typescript';
import { REPO_ROOT } from './paths';

export const SDK_ROOT = resolve(REPO_ROOT, 'libs/sdk-typescript');
export const SDK_SOURCE_ROOT = resolve(SDK_ROOT, 'src');

const SDK_TSCONFIG = resolve(SDK_ROOT, 'tsconfig.json');
const SDK_ENTRY = resolve(SDK_SOURCE_ROOT, 'index.ts');

export interface SdkExport {
	readonly name: string;
	readonly symbol: ts.Symbol;
}

export interface SdkProgram {
	readonly checker: ts.TypeChecker;
	readonly exports: readonly SdkExport[];
	readonly moduleExports: (path: string) => readonly SdkExport[];
}

function loadProgram(): ts.Program {
	const config = ts.getParsedCommandLineOfConfigFile(
		SDK_TSCONFIG,
		{},
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
				throw new Error(
					ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
				);
			},
		}
	);
	if (!config) {
		throw new Error(`Could not read ${SDK_TSCONFIG}`);
	}
	return ts.createProgram([SDK_ENTRY], config.options);
}

export function resolvedSymbol(
	checker: ts.TypeChecker,
	symbol: ts.Symbol
): ts.Symbol {
	return symbol.flags & ts.SymbolFlags.Alias
		? checker.getAliasedSymbol(symbol)
		: symbol;
}

export function loadSdkProgram(): SdkProgram {
	const program = loadProgram();
	const checker = program.getTypeChecker();
	const moduleExports = (path: string): SdkExport[] => {
		const source = program.getSourceFile(path);
		const moduleSymbol = source && checker.getSymbolAtLocation(source);
		if (!moduleSymbol) {
			throw new Error(`Could not load the SDK module ${path}`);
		}
		return checker.getExportsOfModule(moduleSymbol).map((exported) => ({
			name: exported.name,
			symbol: resolvedSymbol(checker, exported),
		}));
	};
	return { checker, exports: moduleExports(SDK_ENTRY), moduleExports };
}
