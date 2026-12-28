/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	currentLegalDocument,
	LEGAL_DOCUMENT_KINDS,
	type LegalDocumentKind,
	LegalDocumentVariant,
	type LegalDocumentVersion,
	legalDocumentPath,
	type ResolvedLegalDocument,
	resolveLegalDocument,
	upcomingLegalDocument,
} from '@snapflow/legal';
import { TypedConfigService } from '../../config/services/typed-config.service';
import type { PublicLegalDocumentDto } from '../dto/public-legal-config.dto';

function documentKey(
	kind: LegalDocumentKind,
	variant: LegalDocumentVariant
): string {
	return `${kind}/${variant}`;
}

@Injectable()
export class LegalDocumentService {
	private readonly documents: ReadonlyMap<string, ResolvedLegalDocument>;

	constructor(private readonly config: TypedConfigService) {
		const values = { entity: config.get('legalEntity') };
		this.documents = new Map(
			LEGAL_DOCUMENT_KINDS.flatMap((kind) =>
				Object.values(LegalDocumentVariant).flatMap((variant) => {
					const document = resolveLegalDocument(kind, variant, values);
					return document ? [[documentKey(kind, variant), document]] : [];
				})
			)
		);
	}

	current(kind: LegalDocumentKind, now: Date): ResolvedLegalDocument {
		return this.resolved(currentLegalDocument(kind, now));
	}

	upcoming(kind: LegalDocumentKind, now: Date): ResolvedLegalDocument | null {
		const upcoming = upcomingLegalDocument(kind, now);
		return upcoming ? this.resolved(upcoming) : null;
	}

	offered(
		kind: LegalDocumentKind,
		version: string,
		now: Date
	): ResolvedLegalDocument | null {
		return (
			[this.current(kind, now), this.upcoming(kind, now)].find(
				(document) => document?.metadata.version === version
			) ?? null
		);
	}

	publicDocuments(now: Date): PublicLegalDocumentDto[] {
		return LEGAL_DOCUMENT_KINDS.map((kind) => {
			const upcoming = this.upcoming(kind, now);
			return {
				kind,
				current: this.publicVersion(this.current(kind, now)),
				upcoming: upcoming ? this.publicVersion(upcoming) : null,
			};
		});
	}

	private publicVersion(
		document: ResolvedLegalDocument
	): PublicLegalDocumentDto['current'] {
		const { metadata } = document;
		return {
			version: metadata.version,
			effectiveAt: metadata.effectiveAt,
			title: metadata.title,
			summary: metadata.summary,
			requiresAcceptance: metadata.requiresAcceptance,
			sha256: document.sha256,
			url: `${this.config.getOrThrow('websiteUrl')}${legalDocumentPath(document.kind, document.variant)}`,
		};
	}

	private resolved(version: LegalDocumentVersion): ResolvedLegalDocument {
		const document = this.documents.get(
			documentKey(version.kind, version.variant)
		);
		if (!document) {
			throw new Error(
				`The ${version.variant} ${version.kind} document was not resolved at startup`
			);
		}
		return document;
	}
}
