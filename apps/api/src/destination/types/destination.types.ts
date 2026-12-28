/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export interface DestinationCredentials {
	accessKeyId: string;
	secretAccessKey: string;
}

export interface DestinationConnection extends DestinationCredentials {
	endpoint: string;
	region: string;
	bucket: string;
}

export interface DestinationFile {
	key: string;
	sizeBytes: number;
	modifiedAt: Date;
	encrypted: boolean;
}

export interface DestinationFileQuery {
	prefix?: string;
	search?: string;
	matches?: (file: DestinationFile) => boolean;
	limit: number;
}

export interface DestinationFilePage {
	files: DestinationFile[];
	truncated: boolean;
}

export interface DestinationRetention {
	keepLatest?: number | null;
	maximumAgeDays?: number | null;
	maximumTotalBytes?: number | null;
}
