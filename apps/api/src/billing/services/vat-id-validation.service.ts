/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';
import { errorMessage } from '../../common/utils/error/error.util';
import type { Configuration } from '../../config/configuration.config';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	HMRC_VAT_CHECK,
	UK_COUNTRY_CODE,
	VAT_NUMBER_SEPARATOR_PATTERN,
	VIES_CHECK_PATH,
	VIES_COUNTRY_CODE_OVERRIDES,
} from '../constants/billing-profile.constants';
import {
	parseUkVatNumber,
	UkVatNumberKind,
} from '../utils/billing-profile/uk-vat-number.util';

export const VatIdCheck = {
	VALID: 'valid',
	INVALID: 'invalid',
	UNAVAILABLE: 'unavailable',
} as const;

export type VatIdCheckResult =
	| { readonly outcome: typeof VatIdCheck.VALID; readonly name: string | null }
	| { readonly outcome: typeof VatIdCheck.INVALID }
	| { readonly outcome: typeof VatIdCheck.UNAVAILABLE };

type VatIdCheckSettings = Configuration['consumer']['vatIdCheck'];

type HmrcCredentials = NonNullable<VatIdCheckSettings['hmrcCredentials']>;

interface HmrcToken {
	readonly value: string;
	readonly expiresAt: number;
}

const UNAVAILABLE: VatIdCheckResult = { outcome: VatIdCheck.UNAVAILABLE };

const INVALID: VatIdCheckResult = { outcome: VatIdCheck.INVALID };

const UNKNOWN_NAME = '---';

const HTTP_NOT_FOUND = 404;

const HTTP_UNAUTHORIZED = 401;

const viesResponseSchema = z.object({
	valid: z.boolean(),
	name: z.string().nullish(),
});

const hmrcTokenSchema = z.object({
	access_token: z.string().min(1),
	expires_in: z.number().positive(),
});

const hmrcErrorSchema = z.object({ code: z.string() });

const hmrcLookupSchema = z.object({
	target: z.object({ name: z.string().nullish() }),
});

function viesCountryCode(country: string): string {
	return VIES_COUNTRY_CODE_OVERRIDES[country] ?? country;
}

function viesVatNumber(country: string, vatId: string): string {
	const compact = vatId.replace(VAT_NUMBER_SEPARATOR_PATTERN, '').toUpperCase();
	const prefix = viesCountryCode(country);
	return compact.startsWith(prefix) ? compact.slice(prefix.length) : compact;
}

function registeredName(name: string | null | undefined): string | null {
	const trimmed = name?.trim();
	return trimmed && trimmed !== UNKNOWN_NAME ? trimmed : null;
}

@Injectable()
export class VatIdValidationService {
	private readonly logger = new Logger(VatIdValidationService.name);

	private hmrcToken: HmrcToken | null = null;

	constructor(private readonly config: TypedConfigService) {}

	ukRegisterAvailable(): boolean {
		return (
			this.config.getOrThrow('consumer').vatIdCheck.hmrcCredentials !== null
		);
	}

	async check(country: string, vatId: string): Promise<VatIdCheckResult> {
		const settings = this.config.getOrThrow('consumer').vatIdCheck;
		const register = country === UK_COUNTRY_CODE ? 'HMRC' : 'VIES';
		try {
			return country === UK_COUNTRY_CODE
				? await this.checkUk(settings, vatId)
				: await this.checkVies(settings, country, vatId);
		} catch (error) {
			this.logger.warn(
				`${register} is unreachable; the VAT number stays unchecked: ${errorMessage(error)}`
			);
			return UNAVAILABLE;
		}
	}

	private async checkVies(
		settings: VatIdCheckSettings,
		country: string,
		vatId: string
	): Promise<VatIdCheckResult> {
		const response = await fetch(`${settings.viesApiUrl}${VIES_CHECK_PATH}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				countryCode: viesCountryCode(country),
				vatNumber: viesVatNumber(country, vatId),
			}),
			signal: AbortSignal.timeout(settings.requestTimeoutMilliseconds),
		});
		if (!response.ok) {
			this.logger.warn(
				`VIES answered ${response.status}; the VAT number stays unchecked`
			);
			return UNAVAILABLE;
		}
		const parsed = viesResponseSchema.safeParse(await response.json());
		if (!parsed.success) {
			this.logger.warn(
				'VIES sent an unexpected answer; the VAT number stays unchecked'
			);
			return UNAVAILABLE;
		}
		return parsed.data.valid
			? { outcome: VatIdCheck.VALID, name: registeredName(parsed.data.name) }
			: INVALID;
	}

	private async checkUk(
		settings: VatIdCheckSettings,
		vatId: string
	): Promise<VatIdCheckResult> {
		const number = parseUkVatNumber(vatId);
		if (number === null) return INVALID;
		if (
			number.kind === UkVatNumberKind.AUTHORITY ||
			settings.hmrcCredentials === null
		) {
			return UNAVAILABLE;
		}
		const token = await this.hmrcAccessToken(
			settings,
			settings.hmrcCredentials
		);
		if (token === null) return UNAVAILABLE;
		const response = await fetch(
			`${settings.hmrcApiUrl}${HMRC_VAT_CHECK.LOOKUP_PATH}/${number.vrn}`,
			{
				headers: {
					accept: HMRC_VAT_CHECK.ACCEPT,
					authorization: `Bearer ${token}`,
				},
				signal: AbortSignal.timeout(settings.requestTimeoutMilliseconds),
			}
		);
		if (response.status === HTTP_NOT_FOUND) {
			const refusal = hmrcErrorSchema.safeParse(
				await response.json().catch(() => null)
			);
			if (
				refusal.success &&
				refusal.data.code === HMRC_VAT_CHECK.NOT_REGISTERED_CODE
			) {
				return INVALID;
			}
		}
		if (response.status === HTTP_UNAUTHORIZED) this.hmrcToken = null;
		if (!response.ok) {
			this.logger.warn(
				`HMRC answered ${response.status}; the VAT number stays unchecked`
			);
			return UNAVAILABLE;
		}
		const parsed = hmrcLookupSchema.safeParse(await response.json());
		if (!parsed.success) {
			this.logger.warn(
				'HMRC sent an unexpected answer; the VAT number stays unchecked'
			);
			return UNAVAILABLE;
		}
		return {
			outcome: VatIdCheck.VALID,
			name: registeredName(parsed.data.target.name),
		};
	}

	private async hmrcAccessToken(
		settings: VatIdCheckSettings,
		credentials: HmrcCredentials
	): Promise<string | null> {
		if (this.hmrcToken && this.hmrcToken.expiresAt > Date.now()) {
			return this.hmrcToken.value;
		}
		const response = await fetch(
			`${settings.hmrcApiUrl}${HMRC_VAT_CHECK.TOKEN_PATH}`,
			{
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					grant_type: HMRC_VAT_CHECK.GRANT_TYPE,
					scope: HMRC_VAT_CHECK.SCOPE,
					client_id: credentials.clientId,
					client_secret: credentials.clientSecret,
				}),
				signal: AbortSignal.timeout(settings.requestTimeoutMilliseconds),
			}
		);
		const parsed = response.ok
			? hmrcTokenSchema.safeParse(await response.json())
			: null;
		if (!parsed?.success) {
			this.logger.warn(
				`HMRC refused an access token (status ${response.status}); UK VAT numbers stay unchecked`
			);
			return null;
		}
		const lifetimeSeconds =
			parsed.data.expires_in - HMRC_VAT_CHECK.TOKEN_EXPIRY_MARGIN_SECONDS;
		this.hmrcToken = {
			value: parsed.data.access_token,
			expiresAt: Date.now() + lifetimeSeconds * MILLISECONDS_PER_SECOND,
		};
		return this.hmrcToken.value;
	}
}
