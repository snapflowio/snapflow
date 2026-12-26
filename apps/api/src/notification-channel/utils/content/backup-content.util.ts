/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import {
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
	NOTIFICATION_FOOTER,
	NOTIFICATION_STATUS,
	NotificationTone,
	NTFY_TAG,
} from '../../constants/notification-copy.constants';
import type { NotificationPayloadOf } from '../../schemas/notification-payload.schema';
import type {
	NotificationContent,
	NotificationField,
} from '../../types/notification-content.types';
import { formatDateTime } from './content-format.util';

const SUCCESS_TYPE = 'success';
const ERROR_TYPE = 'error';

type BackupPayload = NotificationPayloadOf<
	| typeof NotificationEvent.DATABASE_BACKUP
	| typeof NotificationEvent.VOLUME_BACKUP
>;

function outcome(payload: BackupPayload) {
	return {
		emoji: payload.succeeded
			? NOTIFICATION_EMOJI.SUCCESS
			: NOTIFICATION_EMOJI.FAILED,
		tone: payload.succeeded
			? NotificationTone.SUCCESS
			: NotificationTone.FAILURE,
		status: payload.succeeded
			? NOTIFICATION_STATUS.SUCCESSFUL
			: NOTIFICATION_STATUS.FAILED,
		type: payload.succeeded ? SUCCESS_TYPE : ERROR_TYPE,
		ntfyTags: payload.succeeded ? NTFY_TAG.SUCCESS : NTFY_TAG.FAILED,
		errorMessage: payload.succeeded ? null : payload.errorMessage,
	};
}

function subjectFields(payload: BackupPayload): NotificationField[] {
	return [
		{
			name: NOTIFICATION_FIELD.PROJECT,
			value: payload.projectName,
			emoji: NOTIFICATION_EMOJI.PROJECT,
		},
		{
			name: NOTIFICATION_FIELD.APPLICATION,
			value: payload.applicationName,
			emoji: NOTIFICATION_EMOJI.APPLICATION,
		},
	];
}

export function databaseBackupContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.DATABASE_BACKUP>,
	occurredAt: Date
): NotificationContent {
	const result = outcome(payload);
	const title = `Database Backup ${result.status}`;
	return {
		title,
		emoji: result.emoji,
		tone: result.tone,
		occurredAt,
		fields: [
			...subjectFields(payload),
			{
				name: NOTIFICATION_FIELD.DATABASE,
				value: payload.databaseType,
				emoji: NOTIFICATION_EMOJI.TYPE,
			},
			{
				name: NOTIFICATION_FIELD.DATABASE_NAME,
				value: payload.databaseName,
				emoji: NOTIFICATION_EMOJI.DATABASE_NAME,
			},
		],
		status: result.status,
		errorMessage: result.errorMessage,
		link: null,
		footer: NOTIFICATION_FOOTER.DATABASE_BACKUP,
		emailSubject: `Database backup for ${payload.applicationName}`,
		summary: `The backup of ${payload.databaseName} on ${payload.applicationName} ${payload.succeeded ? 'completed' : 'failed'}.`,
		ntfyTags: result.ntfyTags,
		custom: {
			title,
			message: payload.succeeded
				? 'Database backup completed successfully'
				: 'Database backup failed',
			projectName: payload.projectName,
			applicationName: payload.applicationName,
			databaseType: payload.databaseType,
			databaseName: payload.databaseName,
			type: result.type,
			errorMessage: payload.errorMessage ?? '',
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: result.type,
		},
		message: null,
	};
}

export function volumeBackupContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.VOLUME_BACKUP>,
	occurredAt: Date
): NotificationContent {
	const result = outcome(payload);
	const title = `Volume Backup ${result.status}`;
	return {
		title,
		emoji: result.emoji,
		tone: result.tone,
		occurredAt,
		fields: [
			...subjectFields(payload),
			{
				name: NOTIFICATION_FIELD.VOLUME_NAME,
				value: payload.volumeName,
				emoji: NOTIFICATION_EMOJI.VOLUME,
			},
			{
				name: NOTIFICATION_FIELD.SERVICE_TYPE,
				value: payload.serviceType,
				emoji: NOTIFICATION_EMOJI.SERVICE_TYPE,
			},
			...(payload.backupSize
				? [
						{
							name: NOTIFICATION_FIELD.BACKUP_SIZE,
							value: payload.backupSize,
							emoji: NOTIFICATION_EMOJI.SIZE,
						},
					]
				: []),
		],
		status: result.status,
		errorMessage: result.errorMessage,
		link: null,
		footer: NOTIFICATION_FOOTER.VOLUME_BACKUP,
		emailSubject: `${title} - ${payload.applicationName}`,
		summary: `The backup of volume ${payload.volumeName} on ${payload.applicationName} ${payload.succeeded ? 'completed' : 'failed'}.`,
		ntfyTags: result.ntfyTags,
		custom: {
			title,
			message: payload.succeeded
				? 'Volume backup completed successfully'
				: 'Volume backup failed',
			projectName: payload.projectName,
			applicationName: payload.applicationName,
			volumeName: payload.volumeName,
			serviceType: payload.serviceType,
			type: result.type,
			errorMessage: payload.errorMessage ?? '',
			backupSize: payload.backupSize ?? '',
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: result.type,
		},
		message: null,
	};
}
