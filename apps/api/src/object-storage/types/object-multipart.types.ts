/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export interface MultipartTarget {
	objectKey: string;
	contentType: string;
	maximumSizeBytes: number;
	metadata?: Record<string, string>;
}

export interface MultipartUpload {
	objectKey: string;
	uploadId: string;
	partSizeBytes: number;
	maximumSizeBytes: number;
}

export interface MultipartPart {
	partNumber: number;
	etag: string;
}
