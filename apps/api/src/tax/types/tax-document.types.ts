/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export interface TaxDocumentRow {
	label: string;
	value: string;
	monospace?: boolean;
}

export interface TaxDocumentSection {
	heading: string;
	rows: readonly TaxDocumentRow[];
	paragraphs: readonly string[];
}

export interface TaxDocumentContent {
	key: string;
	title: string;
	subtitle: string;
	issuer: string;
	createdAt: Date;
	sections: readonly TaxDocumentSection[];
	footer: string;
}

export interface TaxPayer {
	name: string;
	address: string;
	phone: string | null;
	tin: string;
}

export interface TaxDocumentFile {
	body: Buffer;
	filename: string;
}

export interface TaxExportFile extends TaxDocumentFile {
	digest: string;
}
