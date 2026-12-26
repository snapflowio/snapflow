/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import ts from 'typescript';
import type { SdkProgram } from './sdk-program';

const HIDDEN_MODIFIERS = ts.ModifierFlags.Private | ts.ModifierFlags.Protected;
const INTERNAL_NAME_PREFIX = '_';

export interface SdkClass {
	readonly name: string;
	readonly sourceFile: string;
	readonly members: readonly SdkMember[];
}

export interface SdkMember {
	readonly name: string;
	readonly kind: 'method' | 'getter';
}

function publicMember(member: ts.ClassElement): SdkMember | undefined {
	const isMethod = ts.isMethodDeclaration(member);
	if (!isMethod && !ts.isGetAccessorDeclaration(member)) return undefined;
	if (ts.getCombinedModifierFlags(member) & HIDDEN_MODIFIERS) return undefined;
	if (!ts.isIdentifier(member.name)) return undefined;
	const name = member.name.text;
	if (name.startsWith(INTERNAL_NAME_PREFIX)) return undefined;
	return { name, kind: isMethod ? 'method' : 'getter' };
}

function uniqueMembers(members: readonly SdkMember[]): SdkMember[] {
	const seen = new Map<string, SdkMember>();
	for (const member of members) {
		seen.set(`${member.kind}:${member.name}`, member);
	}
	return [...seen.values()];
}

export function exportedSdkClasses(program: SdkProgram): SdkClass[] {
	return program.exports.flatMap(({ name, symbol }) => {
		const declaration = symbol.declarations?.find(ts.isClassDeclaration);
		if (!declaration) return [];
		const members = declaration.members.flatMap((member) => {
			const found = publicMember(member);
			return found ? [found] : [];
		});
		return [
			{
				name,
				sourceFile: declaration.getSourceFile().fileName,
				members: uniqueMembers(members),
			},
		];
	});
}
