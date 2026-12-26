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

export enum RepositoryFileUnavailable {
	PERMISSION = 'permission',
	MISSING = 'missing',
	NOT_A_FILE = 'not_a_file',
	TOO_LARGE = 'too_large',
	BINARY = 'binary',
}

export const repositoryFileUnavailableSchema = contract(
	'RepositoryFileUnavailable',
	z.enum(RepositoryFileUnavailable).meta({
		description:
			'Why the content of a repository file is not shown: your role cannot read it, the file only exists in a patch, or it is not a regular file, too large or binary',
	})
);
