/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CredentialPermissions,
	SYSTEM_ADMIN_CREDENTIAL_PERMISSIONS,
} from '@snapflow/organization-access';
import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import type { TemplateGeneratedAlphabet } from '@snapflow/schemas/template/enums/template-generated-alphabet.enum';
import { TEMPLATE_GENERATED_ALPHABET } from '@snapflow/schemas/template/enums/template-generated-alphabet.enum';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { HTTP_UPSTREAM_PROTOCOL } from '../../networking/enums/http-upstream-protocol.enum';
import { PROXY_PROTOCOL } from '../../networking/enums/proxy-protocol.enum';
import { RESERVED_LABEL_PREFIX } from '../../sandbox/constants/sandbox.constants';

export const TEMPLATE_SANDBOX_LABEL = {
	template: `${RESERVED_LABEL_PREFIX}template`,
	deployment: `${RESERVED_LABEL_PREFIX}template-deployment`,
} as const;

export const TEMPLATE_RESOURCE_NAME_PREFIX = 'app';

export const TEMPLATE_SLUG = {
	suffixLength: 4,
	suffixAlphabet: 'abcdefghijklmnopqrstuvwxyz0123456789',
	separator: '-',
	attempts: 8,
	fallbackBase: 'app',
} as const;

const LOWERCASE_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const UPPERCASE_LETTERS = LOWERCASE_LETTERS.toUpperCase();
const DIGITS = '0123456789';

export const TEMPLATE_GENERATED_ALPHABETS: Readonly<
	Record<TemplateGeneratedAlphabet, string>
> = {
	[TEMPLATE_GENERATED_ALPHABET.ALPHANUMERIC]: `${UPPERCASE_LETTERS}${LOWERCASE_LETTERS}${DIGITS}`,
	[TEMPLATE_GENERATED_ALPHABET.HEX]: `${DIGITS}abcdef`,
	[TEMPLATE_GENERATED_ALPHABET.BASE64URL]: `${UPPERCASE_LETTERS}${LOWERCASE_LETTERS}${DIGITS}-_`,
};

export const TEMPLATE_CANARY_PERMISSIONS: CredentialPermissions =
	SYSTEM_ADMIN_CREDENTIAL_PERMISSIONS;

export const TEMPLATE_DEPLOYMENT_ROUTE = {
	deploy: '/templates/:templateId/deployments',
	update: '/template-deployments/:deploymentId',
	upgrade: '/template-deployments/:deploymentId/upgrade',
	rollback: '/template-deployments/:deploymentId/rollback',
	retry: '/template-deployments/:deploymentId/retry',
} as const;

export const TEMPLATE_DEPLOYMENT_RECONCILE = {
	sweepBatchSize: 100,
	lockKeyPrefix: 'template-deployment-reconcile:',
	lockTtlSeconds: 120,
	probeIntervalMilliseconds: MILLISECONDS_PER_MINUTE,
	probeGraceMilliseconds: 5 * MILLISECONDS_PER_MINUTE,
} as const;

export const TEMPLATE_EXTERNAL_PROBE = {
	tcpTimeoutMilliseconds: 5 * MILLISECONDS_PER_SECOND,
	httpTimeoutMilliseconds: 10 * MILLISECONDS_PER_SECOND,
	endpointHttpProtocol: 'http:',
} as const;

export const BITS_PER_MEGABIT = 1_000_000;

export const TEMPLATE_AUTO_STOP_DISABLED_MINUTES = 0;

export const TEMPLATE_EXPOSURE_POLICY_DEFAULTS = {
	http: {
		path: '/',
		stripPath: false,
		maxBodyBytes: NETWORKING_LIMITS.maximumHttpBodyBytes,
		readTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
		sendTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
		retries: 0,
		streaming: true,
		upstreamProtocol: HTTP_UPSTREAM_PROTOCOL.HTTP,
		allowCredentials: false,
		showBrowserWarning: false,
	},
	tcp: {
		proxyProtocol: PROXY_PROTOCOL.DISABLED,
		idleTimeoutSeconds: NETWORKING_LIMITS.maximumTimeoutSeconds,
		connectionLimit: 1_024,
	},
	udp: {
		idleTimeoutSeconds: 300,
		flowLimit: 1_024,
		packetsPerSecond: 10_000,
		maximumDatagramPayloadBytes: 8_192,
	},
} as const;
