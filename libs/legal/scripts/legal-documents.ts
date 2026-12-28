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

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';
import * as z from 'zod';
import {
	CONSENT_BANNER_DOCUMENT,
	LEGAL_DOCUMENT_FILE_EXTENSION,
	LEGAL_DOCUMENT_KINDS,
	type LegalDocumentKind,
	LegalDocumentVariant,
	NEXT_LEGAL_DOCUMENT_FILE_SUFFIX,
} from '../src/legal-document.constants.ts';
import {
	type ConsentBannerSource,
	consentBannerMetadataSchema,
	type LegalDocumentSource,
	type LegalEntity,
	legalDocumentMetadataSchema,
	legalEntitySchema,
} from '../src/legal-document.schema.ts';
import {
	legalDocumentHash,
	legalDocumentTokenNames,
	legalDocumentTokens,
	normalizeLegalText,
	resolveLegalTemplate,
} from '../src/legal-text.ts';

const LIBRARY_DIRECTORY = join(import.meta.dirname, '..');
const REPOSITORY_DIRECTORY = join(LIBRARY_DIRECTORY, '../..');
const DOCUMENTS_DIRECTORY = join(LIBRARY_DIRECTORY, 'documents');
const GENERATED_DIRECTORY = join(LIBRARY_DIRECTORY, 'src/generated');
const SOURCES_FILE = join(GENERATED_DIRECTORY, 'legal-documents.generated.ts');
const MANIFEST_FILE = join(GENERATED_DIRECTORY, 'manifest.json');
const CONSENT_BANNER_SOURCE_FILE = join(
	GENERATED_DIRECTORY,
	'consent-banner.generated.ts'
);
const CONSENT_BANNER_FILE_NAME = `${CONSENT_BANNER_DOCUMENT}${LEGAL_DOCUMENT_FILE_EXTENSION}`;
const FRONT_MATTER_PATTERN = /^---\n([\s\S]*?)\n---\n/;
const BASE_REF = 'origin/main';
const JSON_INDENT = '\t';
const TEXT_ENCODING = 'utf8';
const LICENSE_HEADER = `/*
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
 */`;

const manifestEntrySchema = z.object({
	kind: z.enum([...LEGAL_DOCUMENT_KINDS, CONSENT_BANNER_DOCUMENT]),
	variant: z.enum(LegalDocumentVariant),
	version: z.string(),
	effectiveAt: z.string(),
	publishedAt: z.string().nullable(),
	textSha256: z.string(),
});

const manifestSchema = z.array(manifestEntrySchema);

type ManifestEntry = z.output<typeof manifestEntrySchema>;

interface DocumentFile {
	readonly source: LegalDocumentSource;
	readonly entry: ManifestEntry;
}

function documentFileName(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant
): string {
	const suffix =
		variant === LegalDocumentVariant.NEXT
			? NEXT_LEGAL_DOCUMENT_FILE_SUFFIX
			: '';
	return `${kind}${suffix}${LEGAL_DOCUMENT_FILE_EXTENSION}`;
}

function blankLegalEntity(): LegalEntity {
	return legalEntitySchema.parse(
		Object.fromEntries(
			Object.entries(legalEntitySchema.shape).map(([key, schema]) => [
				key,
				schema instanceof z.ZodObject
					? Object.fromEntries(
							Object.keys(schema.shape).map((name) => [name, null])
						)
					: null,
			])
		)
	);
}

const PUBLISHED_TOKENS = legalDocumentTokens({ entity: blankLegalEntity() });
const KNOWN_TOKENS = new Set(PUBLISHED_TOKENS.keys());

function readFrontMatterFile(path: string): {
	raw: string;
	frontMatter: unknown;
	body: string;
} {
	const raw = normalizeLegalText(readFileSync(path, TEXT_ENCODING));
	const frontMatter = FRONT_MATTER_PATTERN.exec(raw);
	if (!frontMatter?.[1]) {
		throw new Error(`${path} must start with a YAML front matter block`);
	}
	return {
		raw,
		frontMatter: parseYaml(frontMatter[1]),
		body: raw.slice(frontMatter[0].length),
	};
}

function readDocument(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant
): DocumentFile | null {
	const path = join(DOCUMENTS_DIRECTORY, documentFileName(kind, variant));
	if (!existsSync(path)) return null;
	const { raw, frontMatter, body: template } = readFrontMatterFile(path);
	const metadata = legalDocumentMetadataSchema.parse(frontMatter);
	const unknown = legalDocumentTokenNames(template).filter(
		(name) => !KNOWN_TOKENS.has(name)
	);
	if (unknown.length > 0) {
		throw new Error(`${path} uses unknown tokens: ${unknown.join(', ')}`);
	}
	return {
		source: { metadata, template },
		entry: {
			kind,
			variant,
			version: metadata.version,
			effectiveAt: metadata.effectiveAt,
			publishedAt: metadata.publishedAt ?? null,
			textSha256: legalDocumentHash(
				resolveLegalTemplate(raw, PUBLISHED_TOKENS)
			),
		},
	};
}

function readConsentBanner(): {
	source: ConsentBannerSource;
	entry: ManifestEntry;
} {
	const path = join(DOCUMENTS_DIRECTORY, CONSENT_BANNER_FILE_NAME);
	const { raw, frontMatter, body } = readFrontMatterFile(path);
	const metadata = consentBannerMetadataSchema.parse(frontMatter);
	if (legalDocumentTokenNames(body).length > 0) {
		throw new Error(`${path} must not use tokens`);
	}
	const sha256 = legalDocumentHash(raw);
	return {
		source: { metadata, text: body.trim(), sha256 },
		entry: {
			kind: CONSENT_BANNER_DOCUMENT,
			variant: LegalDocumentVariant.CURRENT,
			version: metadata.version,
			effectiveAt: metadata.version,
			publishedAt: metadata.publishedAt ?? null,
			textSha256: sha256,
		},
	};
}

function assertOnlyKnownFiles(): void {
	const expected = new Set([
		CONSENT_BANNER_FILE_NAME,
		...LEGAL_DOCUMENT_KINDS.flatMap((kind) =>
			Object.values(LegalDocumentVariant).map((variant) =>
				documentFileName(kind, variant)
			)
		),
	]);
	const unexpected = readdirSync(DOCUMENTS_DIRECTORY).filter(
		(name) => !expected.has(name)
	);
	if (unexpected.length > 0) {
		throw new Error(
			`Unexpected files in ${DOCUMENTS_DIRECTORY}: ${unexpected.join(', ')}`
		);
	}
}

function assertNextFollowsCurrent(
	current: DocumentFile,
	next: DocumentFile
): void {
	if (
		next.entry.version <= current.entry.version ||
		next.entry.effectiveAt <= current.entry.effectiveAt
	) {
		throw new Error(
			`The next ${current.entry.kind} version must have a later version and effective date than the current one`
		);
	}
}

function readDocuments(): Record<
	LegalDocumentKind,
	{ current: DocumentFile; next: DocumentFile | null }
> {
	assertOnlyKnownFiles();
	return Object.fromEntries(
		LEGAL_DOCUMENT_KINDS.map((kind) => {
			const current = readDocument(kind, LegalDocumentVariant.CURRENT);
			if (!current) {
				throw new Error(
					`${documentFileName(kind, LegalDocumentVariant.CURRENT)} is missing`
				);
			}
			const next = readDocument(kind, LegalDocumentVariant.NEXT);
			if (next) assertNextFollowsCurrent(current, next);
			return [kind, { current, next }];
		})
	) as Record<
		LegalDocumentKind,
		{ current: DocumentFile; next: DocumentFile | null }
	>;
}

function renderSources(documents: ReturnType<typeof readDocuments>): string {
	const sources = Object.fromEntries(
		Object.entries(documents).map(([kind, { current, next }]) => [
			kind,
			{ current: current.source, next: next?.source ?? null },
		])
	);
	return `${LICENSE_HEADER}

import type { LegalDocumentKind } from '../legal-document.constants';
import type { LegalDocumentSource } from '../legal-document.schema';

export const LEGAL_DOCUMENT_SOURCES: Readonly<
	Record<
		LegalDocumentKind,
		Readonly<{ current: LegalDocumentSource; next: LegalDocumentSource | null }>
	>
> = ${JSON.stringify(sources, null, JSON_INDENT)};
`;
}

function renderConsentBanner(source: ConsentBannerSource): string {
	return `${LICENSE_HEADER}

import type { ConsentBannerSource } from '../legal-document.schema';

export const CONSENT_BANNER: ConsentBannerSource = ${JSON.stringify(source, null, JSON_INDENT)};
`;
}

function manifestEntries(
	documents: ReturnType<typeof readDocuments>
): ManifestEntry[] {
	return Object.values(documents).flatMap(({ current, next }) =>
		next ? [current.entry, next.entry] : [current.entry]
	);
}

function renderManifest(entries: readonly ManifestEntry[]): string {
	return `${JSON.stringify(entries, null, JSON_INDENT)}\n`;
}

function git(args: readonly string[]): string {
	return execFileSync('git', args, {
		cwd: REPOSITORY_DIRECTORY,
		encoding: TEXT_ENCODING,
	}).trim();
}

function baseManifest(): ManifestEntry[] {
	const base = git(['merge-base', BASE_REF, 'HEAD']);
	const path = relative(REPOSITORY_DIRECTORY, MANIFEST_FILE);
	if (git(['ls-tree', '--name-only', base, '--', path]) === '') return [];
	return manifestSchema.parse(JSON.parse(git(['show', `${base}:${path}`])));
}

function changedPublishedTexts(entries: readonly ManifestEntry[]): string[] {
	return baseManifest().flatMap((published) => {
		if (published.publishedAt === null) return [];
		const changed = entries.some(
			(entry) =>
				entry.kind === published.kind &&
				entry.version === published.version &&
				entry.textSha256 !== published.textSha256
		);
		return changed ? [`${published.kind} ${published.version}`] : [];
	});
}

function staleFiles(expected: Readonly<Record<string, string>>): string[] {
	return Object.entries(expected).flatMap(([path, content]) =>
		existsSync(path) && readFileSync(path, TEXT_ENCODING) === content
			? []
			: [relative(REPOSITORY_DIRECTORY, path)]
	);
}

function main(): void {
	const { values } = parseArgs({
		options: { check: { type: 'boolean', default: false } },
	});
	const documents = readDocuments();
	const consentBanner = readConsentBanner();
	const entries = [...manifestEntries(documents), consentBanner.entry];
	const files = {
		[SOURCES_FILE]: renderSources(documents),
		[CONSENT_BANNER_SOURCE_FILE]: renderConsentBanner(consentBanner.source),
		[MANIFEST_FILE]: renderManifest(entries),
	};
	if (!values.check) {
		for (const [path, content] of Object.entries(files)) {
			writeFileSync(path, content);
		}
		return;
	}
	const problems = [
		...staleFiles(files).map(
			(path) => `${path} is out of date; run moon run legal:generate`
		),
		...changedPublishedTexts(entries).map(
			(document) =>
				`The published text of ${document} changed; give the change a new version date`
		),
	];
	if (problems.length > 0) {
		throw new Error(problems.join('\n'));
	}
}

main();
