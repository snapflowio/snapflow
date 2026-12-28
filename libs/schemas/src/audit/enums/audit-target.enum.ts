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

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util';

export enum AuditTarget {
	REGISTRY = 'registry',
	MACHINE = 'machine',
	EDGE = 'edge',
	EDGE_CUTOVER = 'edge_cutover',
	ABUSE_CASE = 'abuse_case',
	ABUSE_REPORT = 'abuse_report',
	PRICE_SUGGESTION = 'price_suggestion',
	PROJECT = 'project',
	ENVIRONMENT = 'environment',
	SERVICE = 'service',
	APPLICATION = 'application',
	COMPOSE = 'compose',
	DATABASE = 'database',
	MOUNT = 'mount',
	PATCH = 'patch',
	PORT = 'port',
	REDIRECT = 'redirect',
	MAINTENANCE_PAGE = 'maintenance_page',
	BASIC_AUTH = 'basic_auth',
	DOMAIN = 'domain',
	DEPLOYMENT = 'deployment',
	PREVIEW_DEPLOYMENT = 'preview_deployment',
	ROLLBACK = 'rollback',
	TAG = 'tag',
	DESTINATION = 'destination',
	SCHEDULE = 'schedule',
	SERVICE_BACKUP = 'service_backup',
	VOLUME_ARCHIVE = 'volume_archive',
	SANDBOX = 'sandbox',
	EXPOSURE = 'exposure',
	SNAPSHOT = 'snapshot',
	USER = 'user',
	LEGAL_ACCEPTANCE = 'legal_acceptance',
	VOLUME = 'volume',
	BILLING = 'billing',
	PAYMENT_WALLET = 'payment_wallet',
	PAYMENT_CHANNEL = 'payment_channel',
	CUSTOMER_REFUND = 'customer_refund',
	EARNINGS_REDUCTION = 'earnings_reduction',
	SANCTIONS_CASE = 'sanctions_case',
	OFAC_REPORT = 'ofac_report',
	SETTLEMENT_ALERT = 'settlement_alert',
	SETTLEMENT_MARGIN = 'settlement_margin',
	SANCTIONS_LIST = 'sanctions_list',
	TAX_PROFILE = 'tax_profile',
	SECRET = 'secret',
	SETTINGS = 'settings',
	API_KEY = 'api_key',
	ORGANIZATION = 'organization',
	MEMBER = 'member',
	INVITATION = 'invitation',
	ORGANIZATION_ROLE = 'organization_role',
	SESSION = 'session',
	SUPPORT_ACCESS_GRANT = 'support_access_grant',
	PASSKEY = 'passkey',
	TWO_FACTOR = 'two_factor',
	WEBHOOK_ENDPOINT = 'webhook_endpoint',
	WEBHOOK_DELIVERY = 'webhook_delivery',
	NOTIFICATION_CHANNEL = 'notification_channel',
	GIT_PROVIDER = 'git_provider',
	SSH_KEY = 'ssh_key',
	SSH_KNOWN_HOST = 'ssh_known_host',
	TEMPLATE = 'template',
}

export const auditTargetSchema = contract(
	'AuditTarget',
	z.enum(AuditTarget).meta({ description: 'What an audit event changed' })
);
