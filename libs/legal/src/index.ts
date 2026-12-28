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

export {
	currentLegalDocument,
	hasNextLegalDocument,
	type LegalDocumentVersion,
	legalDocumentHistoryUrl,
	legalDocumentPath,
	legalDocumentSourceUrl,
	type ResolvedLegalDocument,
	resolveLegalDocument,
	upcomingLegalDocument,
} from './legal-document';
export {
	LEGAL_DOCUMENT_HISTORY_URL,
	LEGAL_DOCUMENT_KINDS,
	LegalDocumentKind,
	LegalDocumentVariant,
} from './legal-document.constants';
export {
	type LegalContact,
	type LegalDocumentMetadata,
	type LegalEntity,
	legalContactSchema,
	legalEntitySchema,
} from './legal-document.schema';
export { LEGAL_POLICY } from './legal-policy.constants';
export { type LegalDocumentValues, legalDocumentHash } from './legal-text';
