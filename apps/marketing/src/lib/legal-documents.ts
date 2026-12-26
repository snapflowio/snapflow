/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LEGAL_DOCUMENT_KINDS,
	type LegalDocumentKind,
	LegalDocumentVariant,
	legalDocumentHistoryUrl,
	legalDocumentPath,
	type ResolvedLegalDocument,
	resolveLegalDocument,
} from '@snapflow/legal';
import { LEGAL_ENTITY } from '@/config/legal-entity';
import { renderLegalMarkdown } from './legal-markdown';

const ROOT_PATH = '/';
const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
	dateStyle: 'long',
	timeZone: 'UTC',
});

export interface LegalDocumentRoute {
	readonly path: string;
	readonly document: ResolvedLegalDocument;
	readonly next: ResolvedLegalDocument | null;
}

export interface LegalRedirectRoute {
	readonly path: string;
	readonly redirectTo: string;
}

export interface LegalDocumentPageProps {
	readonly title: string;
	readonly effectiveAt: string;
	readonly effectiveOn: string;
	readonly historyHref: string;
	readonly html: string;
	readonly next: {
		readonly href: string;
		readonly effectiveOn: string;
	} | null;
}

function resolve(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant
): ResolvedLegalDocument | null {
	return resolveLegalDocument(kind, variant, { entity: LEGAL_ENTITY });
}

function formatLegalDate(date: string): string {
	return DATE_FORMAT.format(new Date(date));
}

function currentRoute(kind: LegalDocumentKind): LegalDocumentRoute {
	const document = resolve(kind, LegalDocumentVariant.CURRENT);
	if (!document) throw new Error(`The ${kind} document has no file.`);
	return {
		path: legalDocumentPath(kind, LegalDocumentVariant.CURRENT),
		document,
		next: resolve(kind, LegalDocumentVariant.NEXT),
	};
}

export function currentLegalDocumentRoutes(): LegalDocumentRoute[] {
	return LEGAL_DOCUMENT_KINDS.map(currentRoute);
}

export function legalDocumentRoutes(): LegalDocumentRoute[] {
	return currentLegalDocumentRoutes().flatMap((current) =>
		current.next
			? [
					current,
					{
						path: legalDocumentPath(
							current.document.kind,
							LegalDocumentVariant.NEXT
						),
						document: current.next,
						next: null,
					},
				]
			: [current]
	);
}

export function legalRedirectRoutes(): LegalRedirectRoute[] {
	return currentLegalDocumentRoutes()
		.filter(({ next }) => next === null)
		.map(({ path, document }) => ({
			path: legalDocumentPath(document.kind, LegalDocumentVariant.NEXT),
			redirectTo: path,
		}));
}

export function routeSegments(path: string): string {
	return path.slice(ROOT_PATH.length);
}

export function legalDocumentPageProps({
	document,
	next,
}: LegalDocumentRoute): LegalDocumentPageProps {
	return {
		title: document.metadata.title,
		effectiveAt: document.metadata.effectiveAt,
		effectiveOn: formatLegalDate(document.metadata.effectiveAt),
		historyHref: legalDocumentHistoryUrl(document.kind),
		html: renderLegalMarkdown(document.text),
		next: next && {
			href: legalDocumentPath(next.kind, LegalDocumentVariant.NEXT),
			effectiveOn: formatLegalDate(next.metadata.effectiveAt),
		},
	};
}

export function legalManifest() {
	return legalDocumentRoutes().map(({ path, document }) => ({
		kind: document.kind,
		path,
		version: document.metadata.version,
		effectiveAt: document.metadata.effectiveAt,
		sha256: document.sha256,
	}));
}
