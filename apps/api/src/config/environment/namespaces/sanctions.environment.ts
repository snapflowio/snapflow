/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PRODUCTION_ONLY } from '../../constants/deployment-environment.constants';
import {
	DEFAULT_GPU_RESTRICTED_CUSTOMER_COUNTRIES,
	DEFAULT_SANCTIONED_COUNTRIES,
	DEFAULT_SANCTIONED_SUBDIVISIONS,
	DEFAULT_SANCTIONS_APPEAL_RETENTION_DAYS,
	DEFAULT_SANCTIONS_FULL_RESCREEN_INTERVAL_SECONDS,
	DEFAULT_SANCTIONS_LIST_URL,
	DEFAULT_SANCTIONS_NAME_SCORE,
	DEFAULT_SANCTIONS_RECORD_RETENTION_DAYS,
	DEFAULT_SANCTIONS_REVIEW_HOURS,
	MINIMUM_SANCTIONS_RECORD_RETENTION_DAYS,
} from '../../constants/sanctions-environment.constants';
import {
	countryCodeListText,
	evmAddressText,
	httpsUrlText,
	integerAtLeastText,
	percentText,
	positiveIntegerText,
	subdivisionCodeListText,
	text,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

const LIST_DOWNLOAD_RULE =
	'The worker downloads it once a day over HTTPS, refusing redirects to plain HTTP.';

export const sanctionsEnvironment = defineEnvironment(
	{
		title: 'Sanctions and export control',
		description:
			"Snapflow's own sanctions screening: the blocked places, the official OFAC, EU, UK and UN lists it downloads and matches names and wallet addresses against, the case review and record periods, the Blocked Property Safe, and the GPU export restriction",
	},
	{
		SANCTIONED_COUNTRIES: environmentVariable(
			countryCodeListText().prefault(DEFAULT_SANCTIONED_COUNTRIES.join(',')),
			{
				description: `Comma-separated ISO 3166-1 alpha-2 countries Snapflow refuses requests from and machines in. Default ${DEFAULT_SANCTIONED_COUNTRIES.join(', ')}.`,
			}
		),
		SANCTIONED_SUBDIVISIONS: environmentVariable(
			subdivisionCodeListText().prefault(
				DEFAULT_SANCTIONED_SUBDIVISIONS.join(',')
			),
			{
				description: `Comma-separated ISO 3166-2 subdivisions refused like SANCTIONED_COUNTRIES. Default ${DEFAULT_SANCTIONED_SUBDIVISIONS.join(', ')} (Crimea, Sevastopol, Donetsk, Luhansk, Zaporizhzhia and Kherson as whole oblasts).`,
			}
		),
		GPU_RESTRICTED_CUSTOMER_COUNTRIES: environmentVariable(
			countryCodeListText().prefault(
				DEFAULT_GPU_RESTRICTED_CUSTOMER_COUNTRIES.join(',')
			),
			{
				description: `Comma-separated ISO 3166-1 alpha-2 countries whose organizations (by billing country, declared country or the IP country at declaration) cannot rent or browse GPU machines; CPU machines stay available. Default ${DEFAULT_GPU_RESTRICTED_CUSTOMER_COUNTRIES.join(', ')}.`,
			}
		),
		SANCTIONS_OFAC_SDN_URL: environmentVariable(
			httpsUrlText().prefault(DEFAULT_SANCTIONS_LIST_URL.OFAC_SDN),
			{
				description: `HTTPS address of the OFAC SDN list (SDN.XML): names, aliases, dates of birth, nationalities, programs and digital currency addresses. ${LIST_DOWNLOAD_RULE} Until it has synced once, wallet linking and relayed transactions are refused.`,
			}
		),
		SANCTIONS_OFAC_CONSOLIDATED_URL: environmentVariable(
			httpsUrlText().prefault(DEFAULT_SANCTIONS_LIST_URL.OFAC_CONSOLIDATED),
			{
				description: `HTTPS address of the OFAC consolidated non-SDN list (CONSOLIDATED.XML). A match on it always needs review and never stops service by itself. ${LIST_DOWNLOAD_RULE}`,
			}
		),
		SANCTIONS_EU_URL: environmentVariable(
			httpsUrlText().prefault(DEFAULT_SANCTIONS_LIST_URL.EU),
			{
				description: `HTTPS address of the EU Financial Sanctions Files full list (XML 1.1), without the token; SANCTIONS_EU_TOKEN is added as the token parameter. ${LIST_DOWNLOAD_RULE}`,
			}
		),
		SANCTIONS_EU_TOKEN: environmentVariable(text().optional(), {
			description:
				'Access token of the EU Financial Sanctions Files account, used by the daily list sync alone and required in production where scheduled jobs run. Without it (development only) the EU list is not synced.',
			secret: true,
		}),
		SANCTIONS_UK_URL: environmentVariable(
			httpsUrlText().prefault(DEFAULT_SANCTIONS_LIST_URL.UK),
			{
				description: `HTTPS address of the FCDO UK Sanctions List XML, the single UK designations list since the OFSI consolidated list closed. ${LIST_DOWNLOAD_RULE}`,
			}
		),
		SANCTIONS_UN_URL: environmentVariable(
			httpsUrlText().prefault(DEFAULT_SANCTIONS_LIST_URL.UN),
			{
				description: `HTTPS address of the UN Security Council consolidated list XML. ${LIST_DOWNLOAD_RULE}`,
			}
		),
		SANCTIONS_NAME_REVIEW_SCORE: environmentVariable(
			percentText().prefault(String(DEFAULT_SANCTIONS_NAME_SCORE.REVIEW)),
			{
				description: `Name match score from 1 to 100 at or above which a screened name opens a case for review. Default ${DEFAULT_SANCTIONS_NAME_SCORE.REVIEW}.`,
			}
		),
		SANCTIONS_NAME_STRONG_SCORE: environmentVariable(
			percentText().prefault(String(DEFAULT_SANCTIONS_NAME_SCORE.STRONG)),
			{
				description: `Name match score from 1 to 100 at or above which a match that also shares a country or nationality with the list entry stops service at once. Default ${DEFAULT_SANCTIONS_NAME_SCORE.STRONG}; at least SANCTIONS_NAME_REVIEW_SCORE.`,
			}
		),
		SANCTIONS_FULL_RESCREEN_INTERVAL_SECONDS: environmentVariable(
			positiveIntegerText().prefault(
				String(DEFAULT_SANCTIONS_FULL_RESCREEN_INTERVAL_SECONDS)
			),
			{
				description: `Seconds between full rescreens of every screened subject against every list; each sync also rescreens against the entries it added. Default ${DEFAULT_SANCTIONS_FULL_RESCREEN_INTERVAL_SECONDS} (weekly).`,
			}
		),
		SANCTIONS_REVIEW_HOURS: environmentVariable(
			positiveIntegerText().prefault(String(DEFAULT_SANCTIONS_REVIEW_HOURS)),
			{
				description: `Business hours (weekends and US federal holidays skipped) staff have to confirm or clear a strong sanctions match. Default ${DEFAULT_SANCTIONS_REVIEW_HOURS}.`,
			}
		),
		SANCTIONS_APPEAL_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault(
				String(DEFAULT_SANCTIONS_APPEAL_RETENTION_DAYS)
			),
			{
				description: `Days after a sanctions appeal is decided before its uploaded evidence is deleted. Default ${DEFAULT_SANCTIONS_APPEAL_RETENTION_DAYS}.`,
			}
		),
		SANCTIONS_RECORD_RETENTION_DAYS: environmentVariable(
			integerAtLeastText(MINIMUM_SANCTIONS_RECORD_RETENTION_DAYS).prefault(
				String(DEFAULT_SANCTIONS_RECORD_RETENTION_DAYS)
			),
			{
				description: `Days sanctions cases, appeals, rejections and OFAC reports, and the records tied to them, are kept after the case closes or the report is filed (31 CFR 501.601). Default ${DEFAULT_SANCTIONS_RECORD_RETENTION_DAYS} (10 years), at least ${MINIMUM_SANCTIONS_RECORD_RETENTION_DAYS}; a lower value stops the API at start.`,
			}
		),
		BLOCKED_PROPERTY_SAFE: environmentVariable(evmAddressText().optional(), {
			description:
				'Address of the Blocked Property Safe, owned by the admin Safe signers, that receives USDC Snapflow must block for a sanctions case; generated treasury batches transfer to it.',
			requiredIn: PRODUCTION_ONLY,
		}),
	}
);
