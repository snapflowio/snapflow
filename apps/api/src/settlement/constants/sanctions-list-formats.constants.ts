/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SanctionedPartyKind } from '../enums/sanctions/sanctioned-party-kind.enum';

export const SANCTIONS_LIST_TEXT = {
	NAME_PART_SEPARATOR: ' ',
	YEAR_PATTERN: /\b\d{4}\b/g,
	YEAR_RANGE_MARKER: ' to ',
	MAXIMUM_YEAR_RANGE: 20,
	ENTRY_ID_PATTERN: /^\S+$/,
	WHITESPACE_PATTERN: /\s+/g,
	ISO_DATE_LENGTH: 10,
	RECORD_COUNT_PATTERN: /^\d+$/,
} as const;

export const LISTED_EVM_ADDRESS = {
	IN_TEXT_PATTERN:
		/(?:\b([A-Z]{2,6})\b[^\w\n]{0,3})?\b(0x[0-9a-fA-F]{40})(?![0-9a-fA-F])/g,
	UNLABELLED_CURRENCY: 'EVM',
} as const;

export const OFAC_XML = {
	ROOT: 'sdnList',
	PUBLISH_INFORMATION: 'publshInformation',
	PUBLISH_DATE: 'Publish_Date',
	RECORD_COUNT: 'Record_Count',
	ENTRY: 'sdnEntry',
	UID: 'uid',
	FIRST_NAME: 'firstName',
	LAST_NAME: 'lastName',
	TYPE: 'sdnType',
	PROGRAM: 'program',
	AKA: 'aka',
	DATE_OF_BIRTH: 'dateOfBirth',
	PLACE_OF_BIRTH: 'placeOfBirth',
	NATIONALITY: 'nationality',
	CITIZENSHIP: 'citizenship',
	ADDRESS: 'address',
	COUNTRY: 'country',
	ID_LIST: 'idList',
	ID: 'id',
	ID_TYPE: 'idType',
	ID_NUMBER: 'idNumber',
} as const;

export const OFAC_FORMAT = {
	PUBLISH_DATE_PATTERN: /^(\d{2})\/(\d{2})\/(\d{4})$/,
	PUBLISH_DATE_ORDER: { month: 1, day: 2, year: 3 },
	DIGITAL_CURRENCY_ID_TYPE_PREFIX: 'Digital Currency Address - ',
	PLACE_SEPARATOR: ',',
	KIND: new Map<string, SanctionedPartyKind>([
		['Individual', SanctionedPartyKind.INDIVIDUAL],
		['Entity', SanctionedPartyKind.ENTITY],
		['Vessel', SanctionedPartyKind.VESSEL],
		['Aircraft', SanctionedPartyKind.AIRCRAFT],
	]) as ReadonlyMap<string, SanctionedPartyKind>,
} as const;

export const EU_XML = {
	ROOT: 'export',
	GENERATION_DATE: 'generationDate',
	ENTITY: 'sanctionEntity',
	LOGICAL_ID: 'logicalId',
	SUBJECT_TYPE: 'subjectType',
	CODE: 'code',
	NAME_ALIAS: 'nameAlias',
	WHOLE_NAME: 'wholeName',
	FIRST_NAME: 'firstName',
	MIDDLE_NAME: 'middleName',
	LAST_NAME: 'lastName',
	BIRTHDATE: 'birthdate',
	YEAR: 'year',
	YEAR_RANGE_FROM: 'yearRangeFrom',
	YEAR_RANGE_TO: 'yearRangeTo',
	CITIZENSHIP: 'citizenship',
	ADDRESS: 'address',
	COUNTRY_ISO2_CODE: 'countryIso2Code',
	REGULATION: 'regulation',
	PROGRAMME: 'programme',
	REMARK: 'remark',
} as const;

export const EU_FORMAT = {
	KIND: new Map<string, SanctionedPartyKind>([
		['person', SanctionedPartyKind.INDIVIDUAL],
		['enterprise', SanctionedPartyKind.ENTITY],
	]) as ReadonlyMap<string, SanctionedPartyKind>,
} as const;

export const UK_XML = {
	ROOT: 'Designations',
	DATE_GENERATED: 'DateGenerated',
	DESIGNATION: 'Designation',
	UNIQUE_ID: 'UniqueID',
	NAME: 'Name',
	NAME_PARTS: ['Name1', 'Name2', 'Name3', 'Name4', 'Name5', 'Name6'],
	NAME_TYPE: 'NameType',
	NON_LATIN_NAME: 'NameNonLatinScript',
	REGIME_NAME: 'RegimeName',
	KIND: 'IndividualEntityShip',
	OTHER_INFORMATION: 'OtherInformation',
	ADDRESS_COUNTRY: 'AddressCountry',
	DOB: 'DOB',
	NATIONALITY: 'Nationality',
	COUNTRY_OF_BIRTH: 'CountryOfBirth',
} as const;

export const UK_FORMAT = {
	DATE_GENERATED_PATTERN: /^(\d{2})\/(\d{2})\/(\d{4})$/,
	DATE_GENERATED_ORDER: { day: 1, month: 2, year: 3 },
	PRIMARY_NAME_TYPE: 'primary name',
	KIND: new Map<string, SanctionedPartyKind>([
		['Individual', SanctionedPartyKind.INDIVIDUAL],
		['Entity', SanctionedPartyKind.ENTITY],
		['Ship', SanctionedPartyKind.VESSEL],
	]) as ReadonlyMap<string, SanctionedPartyKind>,
} as const;

export const UN_XML = {
	ROOT: 'CONSOLIDATED_LIST',
	DATE_GENERATED: 'dateGenerated',
	INDIVIDUAL: 'INDIVIDUAL',
	ENTITY: 'ENTITY',
	REFERENCE_NUMBER: 'REFERENCE_NUMBER',
	NAME_PARTS: ['FIRST_NAME', 'SECOND_NAME', 'THIRD_NAME', 'FOURTH_NAME'],
	NAME_ORIGINAL_SCRIPT: 'NAME_ORIGINAL_SCRIPT',
	ALIAS_NAME: 'ALIAS_NAME',
	LIST_TYPE: 'UN_LIST_TYPE',
	COMMENTS: 'COMMENTS1',
	NATIONALITY: 'NATIONALITY',
	VALUE: 'VALUE',
	COUNTRY: 'COUNTRY',
	ADDRESSES: ['INDIVIDUAL_ADDRESS', 'ENTITY_ADDRESS'],
	PLACE_OF_BIRTH: 'INDIVIDUAL_PLACE_OF_BIRTH',
	DATE_OF_BIRTH: 'INDIVIDUAL_DATE_OF_BIRTH',
	YEAR: 'YEAR',
	DATE: 'DATE',
	FROM_YEAR: 'FROM_YEAR',
	TO_YEAR: 'TO_YEAR',
} as const;

export const UN_FORMAT = {
	KIND: new Map<string, SanctionedPartyKind>([
		['INDIVIDUAL', SanctionedPartyKind.INDIVIDUAL],
		['ENTITY', SanctionedPartyKind.ENTITY],
	]) as ReadonlyMap<string, SanctionedPartyKind>,
} as const;
