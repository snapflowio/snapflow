/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ImageBuildKind } from '../../machine/enums/image-build-kind.enum';

export const BuildKind = { ...ImageBuildKind, FILES: 'files' } as const;

export type BuildKind = (typeof BuildKind)[keyof typeof BuildKind];
