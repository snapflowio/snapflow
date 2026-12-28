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

import { LEGAL_DOCUMENT_SOURCES } from './generated/legal-documents.generated';
import {
	LEGAL_DOCUMENT_FILE_EXTENSION,
	LEGAL_DOCUMENT_HISTORY_URL,
	LEGAL_DOCUMENT_PATH,
	LEGAL_DOCUMENT_REPOSITORY_URL,
	LEGAL_DOCUMENT_SOURCE_DIRECTORY,
	LEGAL_DOCUMENT_SOURCE_PATH_SEGMENT,
	type LegalDocumentKind,
	LegalDocumentVariant,
	NEXT_LEGAL_DOCUMENT_FILE_SUFFIX,
	NEXT_LEGAL_DOCUMENT_PATH_SEGMENT,
} from './legal-document.constants';
import type {
	LegalDocumentMetadata,
	LegalDocumentSource,
} from './legal-document.schema';
import {
	type LegalDocumentValues,
	legalDocumentHash,
	legalDocumentTokens,
	resolveLegalTemplate,
} from './legal-text';

export interface LegalDocumentVersion {
	readonly kind: LegalDocumentKind;
	readonly variant: LegalDocumentVariant;
	readonly metadata: LegalDocumentMetadata;
}

export interface ResolvedLegalDocument extends LegalDocumentVersion {
	readonly text: string;
	readonly sha256: string;
}

function source(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant
): LegalDocumentSource | null {
	const sources = LEGAL_DOCUMENT_SOURCES[kind];
	return variant === LegalDocumentVariant.CURRENT
		? sources.current
		: sources.next;
}

function nextVersion(kind: LegalDocumentKind): LegalDocumentVersion | null {
	const next = source(kind, LegalDocumentVariant.NEXT);
	return next
		? { kind, variant: LegalDocumentVariant.NEXT, metadata: next.metadata }
		: null;
}

function inEffect(version: LegalDocumentVersion, now: Date): boolean {
	return now.getTime() >= Date.parse(version.metadata.effectiveAt);
}

export function currentLegalDocument(
	kind: LegalDocumentKind,
	now: Date
): LegalDocumentVersion {
	const next = nextVersion(kind);
	if (next && inEffect(next, now)) return next;
	return {
		kind,
		variant: LegalDocumentVariant.CURRENT,
		metadata: LEGAL_DOCUMENT_SOURCES[kind].current.metadata,
	};
}

export function upcomingLegalDocument(
	kind: LegalDocumentKind,
	now: Date
): LegalDocumentVersion | null {
	const next = nextVersion(kind);
	return next && !inEffect(next, now) ? next : null;
}

export function hasNextLegalDocument(kind: LegalDocumentKind): boolean {
	return source(kind, LegalDocumentVariant.NEXT) !== null;
}

export function resolveLegalDocument(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant,
	values: LegalDocumentValues
): ResolvedLegalDocument | null {
	const document = source(kind, variant);
	if (!document) return null;
	const tokens = legalDocumentTokens(values);
	const text = resolveLegalTemplate(document.template, tokens);
	return {
		kind,
		variant,
		metadata: {
			...document.metadata,
			summary: document.metadata.summary.map((point) =>
				resolveLegalTemplate(point, tokens)
			),
		},
		text,
		sha256: legalDocumentHash(text),
	};
}

export function legalDocumentPath(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant
): string {
	const path = LEGAL_DOCUMENT_PATH[kind];
	return variant === LegalDocumentVariant.CURRENT
		? path
		: `${path}/${NEXT_LEGAL_DOCUMENT_PATH_SEGMENT}`;
}

export function legalDocumentHistoryUrl(kind: LegalDocumentKind): string {
	return `${LEGAL_DOCUMENT_HISTORY_URL}/${kind}${LEGAL_DOCUMENT_FILE_EXTENSION}`;
}

export function legalDocumentSourceUrl(
	version: Pick<LegalDocumentVersion, 'kind' | 'variant'>,
	revision: string
): string {
	const suffix =
		version.variant === LegalDocumentVariant.NEXT
			? NEXT_LEGAL_DOCUMENT_FILE_SUFFIX
			: '';
	return `${LEGAL_DOCUMENT_REPOSITORY_URL}/${LEGAL_DOCUMENT_SOURCE_PATH_SEGMENT}/${revision}/${LEGAL_DOCUMENT_SOURCE_DIRECTORY}/${version.kind}${suffix}${LEGAL_DOCUMENT_FILE_EXTENSION}`;
}
