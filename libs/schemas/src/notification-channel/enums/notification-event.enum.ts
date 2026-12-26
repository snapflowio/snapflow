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

export enum NotificationEvent {
	APP_DEPLOY = 'appDeploy',
	APP_BUILD_ERROR = 'appBuildError',
	DATABASE_BACKUP = 'databaseBackup',
	VOLUME_BACKUP = 'volumeBackup',
	SERVER_THRESHOLD = 'serverThreshold',
	SERVICE_CRASHED = 'serviceCrashed',
	SERVICE_UNHEALTHY = 'serviceUnhealthy',
	MACHINE_OFFLINE = 'machineOffline',
	SCHEDULE_FAILED = 'scheduleFailed',
	BACKUP_MISSING = 'backupMissing',
	BILLING_LOW_BALANCE = 'billingLowBalance',
}

export const NOTIFICATION_EVENTS = Object.values(NotificationEvent);

export const notificationEventSchema = contract(
	'NotificationEvent',
	z.enum(NotificationEvent).meta({
		description: 'An event a notification channel can subscribe to',
	})
);
