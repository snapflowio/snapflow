/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { z } from 'zod';
import { abuseEnvironment } from './namespaces/abuse.environment';
import { analyticsEnvironment } from './namespaces/analytics.environment';
import { authenticationEnvironment } from './namespaces/authentication.environment';
import { billingEnvironment } from './namespaces/billing.environment';
import { cloudflareEnvironment } from './namespaces/cloudflare.environment';
import { consumerEnvironment } from './namespaces/consumer.environment';
import { databaseEnvironment } from './namespaces/database.environment';
import { developmentEnvironment } from './namespaces/development.environment';
import { edgeTlsEnvironment } from './namespaces/edge-tls.environment';
import { egressEnvironment } from './namespaces/egress.environment';
import { emailEnvironment } from './namespaces/email.environment';
import { geoIpEnvironment } from './namespaces/geo-ip.environment';
import { legalEntityEnvironment } from './namespaces/legal-entity.environment';
import { logEnvironment } from './namespaces/log.environment';
import { machineEnvironment } from './namespaces/machine.environment';
import { metricEnvironment } from './namespaces/metric.environment';
import { networkEnvironment } from './namespaces/network.environment';
import { observabilityEnvironment } from './namespaces/observability.environment';
import { processEnvironment } from './namespaces/process.environment';
import { publicUrlsEnvironment } from './namespaces/public-urls.environment';
import { redisEnvironment } from './namespaces/redis.environment';
import { retentionEnvironment } from './namespaces/retention.environment';
import { sanctionsEnvironment } from './namespaces/sanctions.environment';
import { sandboxEnvironment } from './namespaces/sandbox.environment';
import { settlementEnvironment } from './namespaces/settlement.environment';
import { snapshotManagerEnvironment } from './namespaces/snapshot-manager.environment';
import { socialSignInEnvironment } from './namespaces/social-sign-in.environment';
import { objectStorageEnvironment } from './namespaces/storage.environment';
import { taxEnvironment } from './namespaces/tax.environment';
import { vaultEnvironment } from './namespaces/vault.environment';
import { webhookEnvironment } from './namespaces/webhook.environment';

export const BASE_ENVIRONMENT_NAMESPACES = [
	processEnvironment,
	observabilityEnvironment,
] as const;

export const ENVIRONMENT_NAMESPACES = [
	...BASE_ENVIRONMENT_NAMESPACES,
	publicUrlsEnvironment,
	analyticsEnvironment,
	networkEnvironment,
	authenticationEnvironment,
	socialSignInEnvironment,
	abuseEnvironment,
	databaseEnvironment,
	redisEnvironment,
	emailEnvironment,
	objectStorageEnvironment,
	snapshotManagerEnvironment,
	sandboxEnvironment,
	machineEnvironment,
	geoIpEnvironment,
	vaultEnvironment,
	edgeTlsEnvironment,
	cloudflareEnvironment,
	settlementEnvironment,
	sanctionsEnvironment,
	billingEnvironment,
	consumerEnvironment,
	egressEnvironment,
	legalEntityEnvironment,
	taxEnvironment,
	webhookEnvironment,
	logEnvironment,
	metricEnvironment,
	retentionEnvironment,
	developmentEnvironment,
] as const;

export type RegisteredNamespace = (typeof ENVIRONMENT_NAMESPACES)[number];

type UnionToIntersection<Union> = (
	Union extends unknown
		? (value: Union) => void
		: never
) extends (value: infer Intersection) => void
	? Intersection
	: never;

export type EnvironmentValues<
	Namespace extends RegisteredNamespace = RegisteredNamespace,
> = UnionToIntersection<
	Namespace extends RegisteredNamespace ? z.output<Namespace['schema']> : never
>;
