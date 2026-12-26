/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TriggerDef } from '@mikro-orm/core';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';

export const AUDIT_LOG_RETENTION_SETTING = {
	name: 'snapflow.personal_data_retention',
	value: 'on',
} as const;

export const AUDIT_LOG_PERSONAL_DATA_COLUMNS = [
	'actorEmail',
	'actorDisplayName',
	'ipAddress',
	'userAgent',
] as const;

const personalDataColumns = `array[${sqlValueList(AUDIT_LOG_PERSONAL_DATA_COLUMNS)}]`;

export const AUDIT_LOG_IMMUTABLE_TRIGGER = {
	name: 'audit_log_immutable',
	timing: 'before',
	events: ['update', 'delete'],
	body: `
		if TG_OP = 'DELETE' then
			if current_setting('${AUDIT_LOG_RETENTION_SETTING.name}', true) = '${AUDIT_LOG_RETENTION_SETTING.value}' then
				return OLD;
			end if;
			raise exception 'Audit logs are deleted by the retention purge only.'
				using errcode = 'integrity_constraint_violation';
		end if;
		if OLD."statusCode" is null then
			return NEW;
		end if;
		if current_setting('${AUDIT_LOG_RETENTION_SETTING.name}', true) = '${AUDIT_LOG_RETENTION_SETTING.value}'
			and to_jsonb(NEW) - ${personalDataColumns} = to_jsonb(OLD) - ${personalDataColumns} then
			return NEW;
		end if;
		raise exception 'Finalized audit logs are immutable.'
			using errcode = 'integrity_constraint_violation';
	`,
} as const satisfies TriggerDef;
