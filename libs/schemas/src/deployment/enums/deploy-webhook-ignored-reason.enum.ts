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

export enum DeployWebhookIgnoredReason {
	AUTO_DEPLOY_OFF = 'auto_deploy_off',
	UNSUPPORTED_EVENT = 'unsupported_event',
	SOURCE_MISMATCH = 'source_mismatch',
	TRIGGER_MISMATCH = 'trigger_mismatch',
	BRANCH_MISMATCH = 'branch_mismatch',
	REF_DELETED = 'ref_deleted',
	SKIPPED_BY_COMMIT = 'skipped_by_commit',
	NO_WATCHED_CHANGES = 'no_watched_changes',
	IMAGE_MISMATCH = 'image_mismatch',
	ALREADY_HANDLED = 'already_handled',
	PREVIEWS_OFF = 'previews_off',
}

export const deployWebhookIgnoredReasonSchema = contract(
	'DeployWebhookIgnoredReason',
	z.enum(DeployWebhookIgnoredReason).meta({
		description: 'Why a push or pull request event did not start a deployment',
	})
);
