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

export const LegalDocumentKind = {
	TERMS: 'terms',
	HOST_TERMS: 'host-terms',
	PRIVACY: 'privacy',
	CONSUMER_INFORMATION: 'consumer-information',
	DPA: 'dpa',
	SUBPROCESSORS: 'subprocessors',
} as const;

export type LegalDocumentKind =
	(typeof LegalDocumentKind)[keyof typeof LegalDocumentKind];

export const LEGAL_DOCUMENT_KINDS = Object.values(LegalDocumentKind);

export const LegalDocumentVariant = {
	CURRENT: 'current',
	NEXT: 'next',
} as const;

export type LegalDocumentVariant =
	(typeof LegalDocumentVariant)[keyof typeof LegalDocumentVariant];

export const LEGAL_DOCUMENT_PATH: Readonly<Record<LegalDocumentKind, string>> =
	{
		[LegalDocumentKind.TERMS]: '/terms',
		[LegalDocumentKind.HOST_TERMS]: '/host-terms',
		[LegalDocumentKind.PRIVACY]: '/privacy',
		[LegalDocumentKind.CONSUMER_INFORMATION]: '/consumer-information',
		[LegalDocumentKind.DPA]: '/dpa',
		[LegalDocumentKind.SUBPROCESSORS]: '/subprocessors',
	};

export const NEXT_LEGAL_DOCUMENT_PATH_SEGMENT = 'next';

export const LEGAL_DOCUMENT_SOURCE_DIRECTORY = 'libs/legal/documents';

export const LEGAL_DOCUMENT_REPOSITORY_URL =
	'https://github.com/snapflowio/snapflow';

export const LEGAL_DOCUMENT_HISTORY_URL = `${LEGAL_DOCUMENT_REPOSITORY_URL}/commits/main/${LEGAL_DOCUMENT_SOURCE_DIRECTORY}`;

export const LEGAL_DOCUMENT_SOURCE_PATH_SEGMENT = 'blob';

export const LEGAL_DOCUMENT_FILE_EXTENSION = '.md';

export const NEXT_LEGAL_DOCUMENT_FILE_SUFFIX = '.next';

export const CONSENT_BANNER_DOCUMENT = 'consent-banner';
