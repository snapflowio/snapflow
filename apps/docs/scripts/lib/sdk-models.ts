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
import {
	resolvedSymbol,
	SDK_SOURCE_ROOT,
	type SdkProgram,
} from './sdk-program';

const HIDDEN_MODIFIERS = ts.ModifierFlags.Private | ts.ModifierFlags.Protected;

const MODEL_SOURCES = [
	{
		generated: resolve(REPO_ROOT, 'libs/api-client/src/types.gen.ts'),
		exportList: resolve(SDK_SOURCE_ROOT, 'types/api-models.ts'),
	},
	{
		generated: resolve(REPO_ROOT, 'libs/toolbox-api-client/src/types.gen.ts'),
		exportList: resolve(SDK_SOURCE_ROOT, 'types/toolbox-models.ts'),
	},
] as const;

export interface UnexportedSdkModel {
	readonly name: string;
	readonly exportList: string;
	readonly usedBy: string;
}

export interface ShadowedSdkModel {
	readonly name: string;
	readonly exportList: string;
}

function declarationFiles(symbol: ts.Symbol | undefined): string[] {
	return (symbol?.declarations ?? []).map(
		(declaration) => declaration.getSourceFile().fileName
	);
}

function modelSource(symbol: ts.Symbol | undefined) {
	const files = declarationFiles(symbol);
	return MODEL_SOURCES.find(({ generated }) => files.includes(generated));
}

function isModel(symbol: ts.Symbol): boolean {
	return (
		modelSource(symbol) !== undefined &&
		(symbol.declarations ?? []).some(
			(declaration) =>
				ts.isTypeAliasDeclaration(declaration) ||
				ts.isVariableDeclaration(declaration)
		)
	);
}

function isSdkSource(symbol: ts.Symbol | undefined): boolean {
	return declarationFiles(symbol).some((file) =>
		file.startsWith(SDK_SOURCE_ROOT)
	);
}

function isGeneratedNode(node: ts.Node): boolean {
	const file = node.getSourceFile().fileName;
	return MODEL_SOURCES.some(({ generated }) => generated === file);
}

function referencedName(node: ts.Node): ts.EntityName | undefined {
	if (ts.isTypeReferenceNode(node)) return node.typeName;
	if (ts.isTypeQueryNode(node)) return node.exprName;
	return undefined;
}

class ModelUsage {
	readonly usedBy = new Map<ts.Symbol, string>();
	private readonly seenTypes = new Set<ts.Type>();

	constructor(private readonly checker: ts.TypeChecker) {}

	require(symbol: ts.Symbol, usedBy: string): void {
		if (this.usedBy.has(symbol)) return;
		this.usedBy.set(symbol, usedBy);
		for (const declaration of symbol.declarations ?? []) {
			if (isGeneratedNode(declaration)) {
				this.requireReferences(declaration, symbol.name);
			}
		}
	}

	requireReferences(node: ts.Node, usedBy: string): void {
		const visit = (child: ts.Node): void => {
			const name = referencedName(child);
			const symbol = name && this.checker.getSymbolAtLocation(name);
			if (symbol) {
				const target = resolvedSymbol(this.checker, symbol);
				if (isModel(target)) this.require(target, usedBy);
			}
			ts.forEachChild(child, visit);
		};
		visit(node);
	}

	requireType(type: ts.Type, usedBy: string): void {
		if (this.seenTypes.has(type)) return;
		this.seenTypes.add(type);
		if (type.aliasSymbol && isModel(type.aliasSymbol)) {
			this.require(type.aliasSymbol, usedBy);
			return;
		}
		if (type.isUnionOrIntersection()) {
			for (const member of type.types) this.requireType(member, usedBy);
			return;
		}
		if (!(type.flags & ts.TypeFlags.Object)) return;
		const objectType = type as ts.ObjectType;
		if (objectType.objectFlags & ts.ObjectFlags.Reference) {
			for (const argument of this.checker.getTypeArguments(
				objectType as ts.TypeReference
			)) {
				this.requireType(argument, usedBy);
			}
		}
		if (isSdkSource(type.symbol)) {
			for (const signature of type.getCallSignatures()) {
				this.requireSignature(signature, usedBy);
			}
		}
		for (const property of this.checker.getPropertiesOfType(type)) {
			this.requireProperty(property, usedBy);
		}
	}

	private requireSignature(signature: ts.Signature, usedBy: string): void {
		for (const parameter of signature.getParameters()) {
			this.requireType(this.checker.getTypeOfSymbol(parameter), usedBy);
		}
		this.requireType(signature.getReturnType(), usedBy);
	}

	private requireProperty(property: ts.Symbol, usedBy: string): void {
		const declarations = property.declarations ?? [];
		const generated = declarations.filter(isGeneratedNode);
		for (const declaration of generated) {
			this.requireReferences(declaration, usedBy);
		}
		if (generated.length > 0 || !isSdkSource(property)) return;
		const hidden = declarations.some(
			(declaration) =>
				ts.getCombinedModifierFlags(declaration) & HIDDEN_MODIFIERS
		);
		if (hidden) return;
		this.requireType(this.checker.getTypeOfSymbol(property), usedBy);
	}
}

function surfaceTypes(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Type[] {
	const declared =
		symbol.flags & (ts.SymbolFlags.Class | ts.SymbolFlags.Interface) ||
		symbol.flags & ts.SymbolFlags.TypeAlias
			? [checker.getDeclaredTypeOfSymbol(symbol)]
			: [];
	const value =
		symbol.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable)
			? [checker.getTypeOfSymbol(symbol)]
			: [];
	return [...declared, ...value];
}

function renamedModels(
	checker: ts.TypeChecker,
	symbol: ts.Symbol
): ts.Symbol[] {
	return (symbol.declarations ?? []).flatMap((declaration) => {
		if (
			!ts.isTypeAliasDeclaration(declaration) ||
			!ts.isTypeReferenceNode(declaration.type) ||
			declaration.type.typeArguments
		) {
			return [];
		}
		const target = checker.getSymbolAtLocation(declaration.type.typeName);
		const model = target && resolvedSymbol(checker, target);
		return model && isModel(model) ? [model] : [];
	});
}

export function unexportedSdkModels(program: SdkProgram): UnexportedSdkModel[] {
	const usage = new ModelUsage(program.checker);
	for (const { name, symbol } of program.exports) {
		if (isModel(symbol)) {
			usage.require(symbol, name);
		} else if (isSdkSource(symbol)) {
			for (const type of surfaceTypes(program.checker, symbol)) {
				usage.requireType(type, name);
			}
		}
	}
	const exported = new Set(
		program.exports.flatMap(({ symbol }) => [
			symbol,
			...renamedModels(program.checker, symbol),
		])
	);
	return [...usage.usedBy].flatMap(([symbol, usedBy]) => {
		const source = modelSource(symbol);
		return source && !exported.has(symbol)
			? [{ name: symbol.name, exportList: source.exportList, usedBy }]
			: [];
	});
}

export function shadowedSdkModels(program: SdkProgram): ShadowedSdkModel[] {
	const published = new Map(
		program.exports.map(({ name, symbol }) => [name, symbol])
	);
	return MODEL_SOURCES.flatMap(({ exportList }) =>
		program
			.moduleExports(exportList)
			.filter(({ name, symbol }) => published.get(name) !== symbol)
			.map(({ name }) => ({ name, exportList }))
	);
}
