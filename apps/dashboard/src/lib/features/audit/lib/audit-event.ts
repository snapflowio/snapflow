/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AuditLog } from '@snapflow/api-client';
import { STAFF_AUDIT_ACTOR } from '@snapflow/schemas/audit/constants/staff-audit-actor.constants';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditOrigin } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { sentenceCase } from '#lib/utils/text.ts';

const CLIENT_ERROR_STATUS = 400;
const WORD_SEPARATOR = /_/g;
const SDK_SOURCE_PREFIX = 'sdk';
const KEY_GLYPH = 'K';
const SYSTEM_GLYPH = '⚙';
const UNKNOWN_ACTOR = 'Unknown';
const SUPPORT_ACTOR = 'Snapflow support';
const UNKNOWN_TARGET = 'resource';

const ACTOR_TYPE = {
	HUMAN: 'human',
	MACHINE: 'machine',
	EDGE: 'edge',
	SYSTEM: 'system',
} as const;

const CREDENTIAL_TYPE = {
	SESSION: 'session',
	API_KEY: 'api_key',
} as const;

export const AUDIT_CATEGORIES = [
	'project',
	'sandbox',
	'snapshot',
	'volume',
	'backup',
	'registry',
	'machine',
	'secret',
	'api_key',
	'git',
	'organization',
	'account',
	'billing',
	'notification',
	'abuse',
] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_LABEL: Record<AuditCategory, string> = {
	project: 'Projects and services',
	sandbox: 'Sandboxes',
	snapshot: 'Snapshots',
	volume: 'Volumes',
	backup: 'Backups',
	registry: 'Registries',
	machine: 'Machines',
	secret: 'Secrets',
	api_key: 'API keys',
	git: 'Git and SSH keys',
	organization: 'Organization',
	account: 'Account security',
	billing: 'Billing',
	notification: 'Webhooks and notifications',
	abuse: 'Abuse',
};

interface AuditTargetDescription {
	category: AuditCategory;
	noun: string;
}

const AUDIT_TARGETS: Record<AuditTarget, AuditTargetDescription> = {
	[AuditTarget.PROJECT]: { category: 'project', noun: 'project' },
	[AuditTarget.ENVIRONMENT]: { category: 'project', noun: 'environment' },
	[AuditTarget.SERVICE]: { category: 'project', noun: 'service' },
	[AuditTarget.APPLICATION]: { category: 'project', noun: 'application' },
	[AuditTarget.COMPOSE]: { category: 'project', noun: 'compose service' },
	[AuditTarget.TEMPLATE]: { category: 'project', noun: 'template' },
	[AuditTarget.DATABASE]: { category: 'project', noun: 'database' },
	[AuditTarget.MOUNT]: { category: 'project', noun: 'mount' },
	[AuditTarget.PATCH]: { category: 'project', noun: 'patch' },
	[AuditTarget.PORT]: { category: 'project', noun: 'port' },
	[AuditTarget.REDIRECT]: { category: 'project', noun: 'redirect' },
	[AuditTarget.MAINTENANCE_PAGE]: {
		category: 'project',
		noun: 'maintenance page',
	},
	[AuditTarget.BASIC_AUTH]: { category: 'project', noun: 'basic auth' },
	[AuditTarget.DOMAIN]: { category: 'project', noun: 'domain' },
	[AuditTarget.DEPLOYMENT]: { category: 'project', noun: 'deployment' },
	[AuditTarget.PREVIEW_DEPLOYMENT]: {
		category: 'project',
		noun: 'preview deployment',
	},
	[AuditTarget.ROLLBACK]: { category: 'project', noun: 'rollback' },
	[AuditTarget.TAG]: { category: 'project', noun: 'tag' },
	[AuditTarget.SCHEDULE]: { category: 'project', noun: 'schedule' },
	[AuditTarget.SANDBOX]: { category: 'sandbox', noun: 'sandbox' },
	[AuditTarget.EXPOSURE]: { category: 'sandbox', noun: 'sandbox exposure' },
	[AuditTarget.SNAPSHOT]: { category: 'snapshot', noun: 'snapshot' },
	[AuditTarget.VOLUME]: { category: 'volume', noun: 'volume' },
	[AuditTarget.DESTINATION]: { category: 'backup', noun: 'destination' },
	[AuditTarget.SERVICE_BACKUP]: { category: 'backup', noun: 'service backup' },
	[AuditTarget.VOLUME_ARCHIVE]: { category: 'backup', noun: 'volume backup' },
	[AuditTarget.REGISTRY]: { category: 'registry', noun: 'registry' },
	[AuditTarget.MACHINE]: { category: 'machine', noun: 'machine' },
	[AuditTarget.EDGE]: { category: 'machine', noun: 'edge' },
	[AuditTarget.EDGE_CUTOVER]: { category: 'machine', noun: 'edge cutover' },
	[AuditTarget.PRICE_SUGGESTION]: {
		category: 'machine',
		noun: 'price suggestion',
	},
	[AuditTarget.SECRET]: { category: 'secret', noun: 'secret' },
	[AuditTarget.API_KEY]: { category: 'api_key', noun: 'API key' },
	[AuditTarget.GIT_PROVIDER]: { category: 'git', noun: 'Git provider' },
	[AuditTarget.SSH_KEY]: { category: 'git', noun: 'SSH key' },
	[AuditTarget.SSH_KNOWN_HOST]: { category: 'git', noun: 'SSH known host' },
	[AuditTarget.ORGANIZATION]: {
		category: 'organization',
		noun: 'organization',
	},
	[AuditTarget.ORGANIZATION_ROLE]: {
		category: 'organization',
		noun: 'organization role',
	},
	[AuditTarget.MEMBER]: { category: 'organization', noun: 'member' },
	[AuditTarget.INVITATION]: { category: 'organization', noun: 'invitation' },
	[AuditTarget.SETTINGS]: { category: 'organization', noun: 'settings' },
	[AuditTarget.USER]: { category: 'account', noun: 'user' },
	[AuditTarget.SESSION]: { category: 'account', noun: 'session' },
	[AuditTarget.SUPPORT_ACCESS_GRANT]: {
		category: 'account',
		noun: 'support access',
	},
	[AuditTarget.PASSKEY]: { category: 'account', noun: 'passkey' },
	[AuditTarget.TWO_FACTOR]: {
		category: 'account',
		noun: 'two-factor authentication',
	},
	[AuditTarget.LEGAL_ACCEPTANCE]: {
		category: 'account',
		noun: 'legal acceptance',
	},
	[AuditTarget.BILLING]: { category: 'billing', noun: 'billing' },
	[AuditTarget.PAYMENT_WALLET]: { category: 'billing', noun: 'payment wallet' },
	[AuditTarget.PAYMENT_CHANNEL]: {
		category: 'billing',
		noun: 'payment channel',
	},
	[AuditTarget.CUSTOMER_REFUND]: { category: 'billing', noun: 'refund' },
	[AuditTarget.EARNINGS_REDUCTION]: {
		category: 'billing',
		noun: 'earnings reduction',
	},
	[AuditTarget.SANCTIONS_CASE]: { category: 'billing', noun: 'account check' },
	[AuditTarget.OFAC_REPORT]: { category: 'billing', noun: 'OFAC report' },
	[AuditTarget.SETTLEMENT_ALERT]: { category: 'billing', noun: 'staff alert' },
	[AuditTarget.SETTLEMENT_MARGIN]: {
		category: 'billing',
		noun: 'platform fees',
	},
	[AuditTarget.SANCTIONS_LIST]: { category: 'billing', noun: 'sanctions list' },
	[AuditTarget.TAX_PROFILE]: { category: 'billing', noun: 'tax form' },
	[AuditTarget.WEBHOOK_ENDPOINT]: {
		category: 'notification',
		noun: 'webhook endpoint',
	},
	[AuditTarget.WEBHOOK_DELIVERY]: {
		category: 'notification',
		noun: 'webhook delivery',
	},
	[AuditTarget.NOTIFICATION_CHANNEL]: {
		category: 'notification',
		noun: 'notification channel',
	},
	[AuditTarget.ABUSE_CASE]: { category: 'abuse', noun: 'abuse case' },
	[AuditTarget.ABUSE_REPORT]: { category: 'abuse', noun: 'abuse report' },
};

const TARGET_PLACEHOLDER = '{target}';

const ACTION_LABELS: Record<AuditAction, string> = {
	[AuditAction.CREATE]: 'Created {target}',
	[AuditAction.UPDATE]: 'Updated {target}',
	[AuditAction.DELETE]: 'Deleted {target}',
	[AuditAction.EXPORT]: 'Exported {target}',
	[AuditAction.UPDATE_QUOTA]: 'Updated the quota of {target}',
	[AuditAction.CREATE_ORGANIZATION_QUOTA]: 'Created an organization quota',
	[AuditAction.UPDATE_ORGANIZATION_QUOTA]: 'Updated the organization quota',
	[AuditAction.DELETE_ORGANIZATION_QUOTA]: 'Deleted the organization quota',
	[AuditAction.UPDATE_SCHEDULING]: 'Changed scheduling of {target}',
	[AuditAction.UPDATE_DRAINING]: 'Changed draining of {target}',
	[AuditAction.START]: 'Started {target}',
	[AuditAction.STOP]: 'Stopped {target}',
	[AuditAction.RESIZE]: 'Resized {target}',
	[AuditAction.REPLACE_LABELS]: 'Replaced labels on {target}',
	[AuditAction.CREATE_BACKUP]: 'Backed up {target}',
	[AuditAction.SET_AUTO_STOP_INTERVAL]: 'Changed auto-stop of {target}',
	[AuditAction.SET_AUTO_ARCHIVE_INTERVAL]: 'Changed auto-archive of {target}',
	[AuditAction.SET_AUTO_DELETE_INTERVAL]: 'Changed auto-delete of {target}',
	[AuditAction.ARCHIVE]: 'Archived {target}',
	[AuditAction.SNAPSHOT]: 'Took a snapshot of {target}',
	[AuditAction.FORK]: 'Forked {target}',
	[AuditAction.PAUSE]: 'Paused {target}',
	[AuditAction.SET_GENERAL_STATUS]: 'Changed the status of {target}',
	[AuditAction.ACTIVATE]: 'Activated {target}',
	[AuditAction.DEACTIVATE]: 'Deactivated {target}',
	[AuditAction.UPDATE_NETWORK_SETTINGS]: 'Changed network settings of {target}',
	[AuditAction.CREATE_SSH_ACCESS]: 'Opened SSH access to {target}',
	[AuditAction.REVOKE_SSH_ACCESS]: 'Revoked SSH access to {target}',
	[AuditAction.RECOVER]: 'Recovered {target}',
	[AuditAction.REVOKE_MACHINE_IDENTITY]: 'Revoked the identity of {target}',
	[AuditAction.SET_MAINTENANCE_MODE]: 'Changed maintenance mode',
	[AuditAction.SET_DRAINING_POLICY]: 'Changed the draining policy',
	[AuditAction.IMPERSONATE]: 'Impersonated {target}',
	[AuditAction.STOP_IMPERSONATING]: 'Stopped impersonating {target}',
	[AuditAction.APPROVE_SUPPORT_ACCESS]: 'Approved emergency {target}',
	[AuditAction.REVOKE_SUPPORT_ACCESS]: 'Revoked {target}',
	[AuditAction.REGISTER]: 'Registered {target}',
	[AuditAction.SUSPEND]: 'Suspended {target}',
	[AuditAction.UNSUSPEND]: 'Unsuspended {target}',
	[AuditAction.RESOLVE_ABUSE_CASE]: 'Resolved {target}',
	[AuditAction.APPLY_ABUSE_ACTION]: 'Applied an abuse action to {target}',
	[AuditAction.DECIDE_ABUSE_REPORT]: 'Decided {target}',
	[AuditAction.RECORD_ABUSE_COURT_ACTION]:
		'Recorded a court action on {target}',
	[AuditAction.RECORD_ABUSE_COUNTER_NOTICE_FORWARDED]:
		'Forwarded the counter-notice of {target}',
	[AuditAction.REVIEW_ABUSE_PROPOSAL]:
		'Reviewed the suspension proposal of {target}',
	[AuditAction.RECORD_NCMEC_REPORT]: 'Recorded the NCMEC report of {target}',
	[AuditAction.TERMINATE_REPEAT_INFRINGER]:
		'Terminated the repeat infringer of {target}',
	[AuditAction.DECIDE_ABUSE_APPEAL]: 'Decided an appeal on {target}',
	[AuditAction.SET_RESTRICTED_EVIDENCE_ACCESS]:
		'Changed evidence access of {target}',
	[AuditAction.SET_USER_ACCESS]: 'Changed waitlist access of {target}',
	[AuditAction.ROTATE_SECRET]: 'Rotated the secret of {target}',
	[AuditAction.REVOKE_SECRET_VERSION]: 'Revoked a version of {target}',
	[AuditAction.REPLACE_SECRET_BINDINGS]: 'Changed where {target} is used',
	[AuditAction.SEND_TEST]: 'Sent a test to {target}',
	[AuditAction.RESEND]: 'Resent {target}',
	[AuditAction.UPDATE_QUOTA_TIER]: 'Changed the quota tier of {target}',
	[AuditAction.UPDATE_EGRESS_TIER]: 'Changed the egress tier of {target}',
	[AuditAction.REQUEST_QUOTA_INCREASE]: 'Requested a quota increase',
	[AuditAction.APPROVE_QUOTA_INCREASE]: 'Approved a quota increase',
	[AuditAction.DENY_QUOTA_INCREASE]: 'Denied a quota increase',
	[AuditAction.CREATE_REFUND]: 'Created {target}',
	[AuditAction.REDUCE_EARNINGS]: 'Reduced host earnings',
	[AuditAction.WITHDRAW_EARNINGS]: 'Withdrew host earnings',
	[AuditAction.WITHDRAW_MARGIN]: 'Prepared a withdrawal of {target}',
	[AuditAction.SUSPEND_ACCOUNT]: 'Suspended payments of {target}',
	[AuditAction.LIFT_SUSPENSION]: 'Lifted the payment suspension of {target}',
	[AuditAction.CONFIRM_SANCTIONS_CASE]: 'Confirmed {target}',
	[AuditAction.CLEAR_SANCTIONS_CASE]: 'Cleared {target}',
	[AuditAction.DELIST_SANCTIONS_CASE]: 'Confirmed the delisting of {target}',
	[AuditAction.LICENSE_SANCTIONS_CASE]: 'Recorded a licence for {target}',
	[AuditAction.TRANSFER_BLOCKED_PROPERTY]:
		'Built the blocked funds transfer of {target}',
	[AuditAction.RELEASE_BLOCKED_PROPERTY]:
		'Built the blocked funds release of {target}',
	[AuditAction.RECORD_BLOCKED_PROPERTY_BATCH]:
		'Recorded an executed blocked funds batch of {target}',
	[AuditAction.DISCARD_BLOCKED_PROPERTY_BATCH]:
		'Discarded a blocked funds batch of {target}',
	[AuditAction.RELEASE_SANCTIONS_DEPOSITS]:
		'Built the deposit release of {target}',
	[AuditAction.REJECT_SANCTIONS_APPEAL]: 'Rejected the appeal against {target}',
	[AuditAction.APPROVE_SANCTIONS_LIST]: 'Approved a held update of {target}',
	[AuditAction.FILE_OFAC_REPORT]: 'Filed {target}',
	[AuditAction.CLOSE_OFAC_REPORT]: 'Closed {target} as not required',
	[AuditAction.ACKNOWLEDGE_SETTLEMENT_ALERT]: 'Acknowledged {target}',
	[AuditAction.UPDATE_TAX_PROFILE]: 'Updated {target}',
	[AuditAction.EXPORT_TAX_YEAR]: 'Exported a tax year',
	[AuditAction.DOWNLOAD_TAX_FORM]: 'Downloaded a tax form of {target}',
	[AuditAction.VERIFY]: 'Verified {target}',
	[AuditAction.ACCEPT_LICENCE]: 'Accepted the licence of {target}',
	[AuditAction.UPGRADE]: 'Upgraded {target}',
	[AuditAction.ROLLBACK]: 'Rolled back {target}',
	[AuditAction.RETRY]: 'Retried {target}',
	[AuditAction.CANCEL]: 'Cancelled {target}',
	[AuditAction.DEPLOY]: 'Deployed {target}',
	[AuditAction.REDEPLOY]: 'Redeployed {target}',
	[AuditAction.RELOAD]: 'Reloaded {target}',
	[AuditAction.RELOCATE]: 'Relocated {target}',
	[AuditAction.REFRESH_TOKEN]: 'Refreshed the token of {target}',
	[AuditAction.CLEAN_QUEUE]: 'Cleared the queue of {target}',
	[AuditAction.FREE_DISK_SPACE]: 'Freed disk space on {target}',
	[AuditAction.RESTART]: 'Restarted {target}',
	[AuditAction.OPEN_TERMINAL]: 'Opened a terminal in {target}',
	[AuditAction.OPEN_FILES]: 'Opened files of {target}',
	[AuditAction.REVEAL_CREDENTIALS]: 'Revealed credentials of {target}',
	[AuditAction.CHANGE_PASSWORD]: 'Changed the password of {target}',
	[AuditAction.REBUILD]: 'Rebuilt {target}',
	[AuditAction.RUN]: 'Ran {target}',
	[AuditAction.RESTORE]: 'Restored {target}',
	[AuditAction.IMPORT]: 'Imported {target}',
	[AuditAction.DOWNLOAD]: 'Downloaded {target}',
	[AuditAction.CONNECT]: 'Connected {target}',
};

export function auditCategoryTargets(
	categories: readonly AuditCategory[]
): AuditTarget[] {
	return Object.values(AuditTarget).filter((target) =>
		categories.includes(AUDIT_TARGETS[target].category)
	);
}

export const AUDIT_ORIGIN_LABEL: Record<AuditOrigin, string> = {
	[AuditOrigin.DASHBOARD]: 'Dashboard',
	[AuditOrigin.API_KEY]: 'API key',
	[AuditOrigin.SDK]: 'SDK',
	[AuditOrigin.MACHINE]: 'Machine',
	[AuditOrigin.SYSTEM]: 'System',
	[AuditOrigin.STAFF_ACCESS]: 'Snapflow staff',
};

export function auditUnknownLabel(value: unknown): string | undefined {
	if (typeof value === 'string') return value;
	if (value && typeof value === 'object') {
		const entries = Object.values(value).filter(
			(entry) => typeof entry === 'string'
		);
		return entries.length > 0 ? entries.join(', ') : undefined;
	}
	return undefined;
}

const ACTIONS: ReadonlySet<string> = new Set(Object.values(AuditAction));
const TARGETS: ReadonlySet<string> = new Set(Object.values(AuditTarget));

function isAuditAction(value: string): value is AuditAction {
	return ACTIONS.has(value);
}

function isAuditTarget(value: string): value is AuditTarget {
	return TARGETS.has(value);
}

function targetNoun(targetType: string | undefined): string {
	if (!targetType) return UNKNOWN_TARGET;
	return isAuditTarget(targetType)
		? AUDIT_TARGETS[targetType].noun
		: targetType.replace(WORD_SEPARATOR, ' ');
}

export function auditActionLabel(event: AuditLog): string {
	const noun = targetNoun(event.targetType);
	return isAuditAction(event.action)
		? ACTION_LABELS[event.action].replace(TARGET_PLACEHOLDER, noun)
		: `${sentenceCase(event.action)} · ${noun}`;
}

export function auditFailed(event: AuditLog): boolean {
	return (
		event.statusCode !== undefined && event.statusCode >= CLIENT_ERROR_STATUS
	);
}

export function auditOrigin(event: AuditLog): AuditOrigin {
	const actorType = auditUnknownLabel(event.actorType);
	const credentialType = auditUnknownLabel(event.credentialType);
	if (actorType === ACTOR_TYPE.SYSTEM) return AuditOrigin.SYSTEM;
	if (actorType !== ACTOR_TYPE.HUMAN) return AuditOrigin.MACHINE;
	if (event.impersonated || event.actorId === STAFF_AUDIT_ACTOR.ID) {
		return AuditOrigin.STAFF_ACCESS;
	}
	if (event.source?.startsWith(SDK_SOURCE_PREFIX)) return AuditOrigin.SDK;
	if (credentialType === CREDENTIAL_TYPE.API_KEY) return AuditOrigin.API_KEY;
	return AuditOrigin.DASHBOARD;
}

export function auditUserLabel(event: AuditLog): string {
	return (
		event.actorDisplayName ||
		event.actorEmail ||
		(auditOrigin(event) === AuditOrigin.SYSTEM
			? AUDIT_ORIGIN_LABEL[AuditOrigin.SYSTEM]
			: UNKNOWN_ACTOR)
	);
}

export function auditActorLabel(event: AuditLog): string {
	const user = auditUserLabel(event);
	return event.impersonated ? `${SUPPORT_ACTOR}, as ${user}` : user;
}

export function auditActorGlyph(event: AuditLog): string {
	const origin = auditOrigin(event);
	if (origin === AuditOrigin.SYSTEM || origin === AuditOrigin.MACHINE) {
		return SYSTEM_GLYPH;
	}
	if (origin === AuditOrigin.API_KEY || origin === AuditOrigin.SDK) {
		return KEY_GLYPH;
	}
	return auditUserLabel(event);
}
