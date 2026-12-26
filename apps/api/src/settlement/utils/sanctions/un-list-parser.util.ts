/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	UN_FORMAT,
	UN_XML,
} from '../../constants/sanctions-list-formats.constants';
import type {
	SanctionedPartyRecord,
	SanctionsListParser,
} from '../../types/sanctions.types';
import { listedEvmAddressesInText } from './listed-evm-address.util';
import {
	emptyPartyDraft,
	nameFromParts,
	type SanctionedPartyDraft,
	sanctionedPartyRecord,
} from './sanctioned-party-draft.util';
import { timestamp, yearSpan, yearsInText } from './sanctions-list-date.util';
import { walkXmlElements, type XmlElement } from './xml-element-walker.util';

const NAME_PARTS: readonly string[] = UN_XML.NAME_PARTS;
const COUNTRY_PARENTS: ReadonlySet<string> = new Set([
	...UN_XML.ADDRESSES,
	UN_XML.PLACE_OF_BIRTH,
]);

interface UnEntryState {
	readonly draft: SanctionedPartyDraft;
	readonly nameParts: string[];
	fromYear: string;
	toYear: string;
}

const emptyEntry = (): UnEntryState => ({
	draft: emptyPartyDraft(),
	nameParts: [],
	fromYear: '',
	toYear: '',
});

function entryField(entry: UnEntryState, name: string, text: string): void {
	const { draft } = entry;
	const namePart = NAME_PARTS.indexOf(name);
	if (namePart >= 0) entry.nameParts[namePart] = text;
	if (name === UN_XML.REFERENCE_NUMBER) draft.entryId = text;
	if (name === UN_XML.LIST_TYPE) draft.programs.push(text);
	if (name === UN_XML.NAME_ORIGINAL_SCRIPT) draft.aliases.push(text);
	if (name === UN_XML.COMMENTS) {
		draft.addresses.push(...listedEvmAddressesInText(text));
	}
}

function dateOfBirthField(
	entry: UnEntryState,
	name: string,
	text: string
): void {
	if (name === UN_XML.YEAR || name === UN_XML.DATE) {
		entry.draft.dobYears.push(...yearsInText(text));
	}
	if (name === UN_XML.FROM_YEAR) entry.fromYear = text;
	if (name === UN_XML.TO_YEAR) entry.toYear = text;
}

function detailField(
	entry: UnEntryState,
	{ name, parent, text }: XmlElement
): void {
	const { draft } = entry;
	if (parent === UN_XML.DATE_OF_BIRTH) dateOfBirthField(entry, name, text);
	if (name === UN_XML.DATE_OF_BIRTH) {
		draft.dobYears.push(...yearSpan(entry.fromYear, entry.toYear));
		entry.fromYear = '';
		entry.toYear = '';
	}
	if (name === UN_XML.ALIAS_NAME) draft.aliases.push(text);
	if (name === UN_XML.VALUE && parent === UN_XML.NATIONALITY) {
		draft.nationalities.push(text);
	}
	if (name === UN_XML.COUNTRY && parent && COUNTRY_PARENTS.has(parent)) {
		draft.countries.push(text);
	}
}

function closeEntry(entry: UnEntryState, name: string): SanctionedPartyRecord {
	const kind = UN_FORMAT.KIND.get(name);
	if (!kind) throw new Error(`"${name}" is not a UN list entry element`);
	entry.draft.kind = kind;
	entry.draft.primaryNames.push(nameFromParts(entry.nameParts));
	return sanctionedPartyRecord(entry.draft);
}

export const parseUnList: SanctionsListParser = async (chunks) => {
	const parties: SanctionedPartyRecord[] = [];
	let entry = emptyEntry();
	let dateGenerated: string | undefined;
	await walkXmlElements(chunks, (element) => {
		const { name, parent, attributes, text } = element;
		if (name === UN_XML.ROOT && !parent) {
			dateGenerated = attributes[UN_XML.DATE_GENERATED];
		} else if (UN_FORMAT.KIND.has(name)) {
			parties.push(closeEntry(entry, name));
			entry = emptyEntry();
		} else if (parent && UN_FORMAT.KIND.has(parent)) {
			entryField(entry, name, text);
		} else {
			detailField(entry, element);
		}
	});
	const publishedAt = timestamp(dateGenerated, 'The UN generation date');
	return {
		version: publishedAt.toISOString(),
		publishedAt,
		declaredRecordCount: null,
		parties,
	};
};
