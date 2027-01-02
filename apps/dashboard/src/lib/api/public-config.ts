/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LegalDocumentKind,
	type PublicConfig,
	type PublicLegalDocument,
} from '@snapflow/api-client';
import { getPublicConfigOptions } from '@snapflow/api-client/svelte-query';
import { CANCELLATION_PAGE_PATH } from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { queryOptions, useQueryClient } from '@tanstack/svelte-query';

const DOCS_PATH = '/docs';
const ISOLATION_DOCS_PATH = `${DOCS_PATH}/concepts/security-and-isolation#differences-from-a-microvm`;
const ABUSE_PATH = '/abuse';
const ACCESSIBILITY_PATH = '/accessibility';

export function publicConfigQueryOptions() {
	return queryOptions({
		...getPublicConfigOptions(),
		gcTime: Number.POSITIVE_INFINITY,
		staleTime: 'static',
	});
}

export function getPublicConfig(): PublicConfig {
	const config = useQueryClient().getQueryData(
		publicConfigQueryOptions().queryKey
	);
	if (!config) {
		throw new Error('The public config was read before the root load ran.');
	}
	return config;
}

export function legalDocument(
	config: PublicConfig,
	kind: LegalDocumentKind
): PublicLegalDocument {
	const document = config.legal.documents.find((entry) => entry.kind === kind);
	if (!document) {
		throw new Error(`The public config lists no ${kind} document.`);
	}
	return document;
}

export function getWebsiteLinks() {
	const config = getPublicConfig();
	const { websiteUrl } = config;
	return {
		docsHref: new URL(DOCS_PATH, websiteUrl).href,
		isolationDocsHref: new URL(ISOLATION_DOCS_PATH, websiteUrl).href,
		homeHref: websiteUrl,
		privacyHref: legalDocument(config, LegalDocumentKind.Privacy).current.url,
		termsHref: legalDocument(config, LegalDocumentKind.Terms).current.url,
		hostTermsHref: legalDocument(config, LegalDocumentKind.HostTerms).current
			.url,
		accessibilityHref: new URL(ACCESSIBILITY_PATH, websiteUrl).href,
		abuseHref: new URL(ABUSE_PATH, websiteUrl).href,
		consumerInformationHref: legalDocument(
			config,
			LegalDocumentKind.ConsumerInformation
		).current.url,
		cancelHref: new URL(CANCELLATION_PAGE_PATH, websiteUrl).href,
	};
}
