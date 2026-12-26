/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { globSync, readFileSync } from 'node:fs';
import ts from 'typescript';

const SOURCE_GLOB = 'src/**/*.ts';
const KIND_OBJECT_SUFFIX = 'NoticeKind';
const COMPARISON_OPERATORS: ReadonlySet<ts.SyntaxKind> = new Set([
	ts.SyntaxKind.EqualsEqualsEqualsToken,
	ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

function parse(file: string): ts.SourceFile {
	return ts.createSourceFile(
		file,
		readFileSync(file, 'utf8'),
		ts.ScriptTarget.Latest,
		true
	);
}

function kindObject(
	declaration: ts.VariableDeclaration
): ts.ObjectLiteralExpression | null {
	const { name, initializer } = declaration;
	if (!ts.isIdentifier(name) || !name.text.endsWith(KIND_OBJECT_SUFFIX)) {
		return null;
	}
	const literal =
		initializer && ts.isAsExpression(initializer)
			? initializer.expression
			: initializer;
	return literal && ts.isObjectLiteralExpression(literal) ? literal : null;
}

function declaredKinds(source: ts.SourceFile): string[] {
	return source.statements
		.filter(ts.isVariableStatement)
		.flatMap((statement) => statement.declarationList.declarations)
		.flatMap((declaration) =>
			(kindObject(declaration)?.properties ?? []).flatMap((property) =>
				property.name && ts.isIdentifier(property.name)
					? [`${declaration.name.getText()}.${property.name.text}`]
					: []
			)
		);
}

function onlyReads(reference: ts.PropertyAccessExpression): boolean {
	const { parent } = reference;
	return (
		ts.isTypeQueryNode(parent) ||
		ts.isCaseClause(parent) ||
		ts.isComputedPropertyName(parent) ||
		(ts.isBinaryExpression(parent) &&
			COMPARISON_OPERATORS.has(parent.operatorToken.kind))
	);
}

function emittedKinds(source: ts.SourceFile, emitted: Set<string>): void {
	const visit = (node: ts.Node): void => {
		if (
			ts.isPropertyAccessExpression(node) &&
			ts.isIdentifier(node.expression) &&
			node.expression.text.endsWith(KIND_OBJECT_SUFFIX) &&
			!onlyReads(node)
		) {
			emitted.add(`${node.expression.text}.${node.name.text}`);
		}
		ts.forEachChild(node, visit);
	};
	visit(source);
}

const sources = globSync(SOURCE_GLOB).map(parse);
const emitted = new Set<string>();
for (const source of sources) emittedKinds(source, emitted);
const silent = sources
	.flatMap(declaredKinds)
	.filter((kind) => !emitted.has(kind));
if (silent.length > 0) {
	process.stderr.write(
		`Notice kinds that nothing sends: ${silent.join(', ')}. Send each from the transaction that makes it true, or delete the kind with its copy.\n`
	);
	process.exitCode = 1;
}
