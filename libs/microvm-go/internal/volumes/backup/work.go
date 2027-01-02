// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package backup

import (
	"context"
	"errors"
	"fmt"
	"os"
	"runtime"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/transfer"
)

type Work struct {
	VolumeID             string
	ArtifactID           string
	PackUpload           microvm.ObjectUpload
	ManifestUploadURL    func() string
	DataKey              string
	Base                 *microvm.VolumeBackupObject
	AttachmentGeneration uint64
	FencingToken         string
	BackupGeneration     uint64
	VolumeSizeBytes      int64
	WorkDir              string
	SourcePath           string
	BaseEntries          map[int64]Entry
	ScratchLimitBytes    int64
	Changes              *Changes
}

func ObjectOf(object microvm.VolumeBackupObject) Object {
	return Object{ArtifactID: object.ArtifactID, URL: object.CurrentURL, DataKey: object.DataKey}
}

func UploadTarget(upload microvm.ObjectUpload) transfer.UploadTarget {
	return transfer.UploadTarget{
		Endpoint: upload.Endpoint, Region: upload.Region, Bucket: upload.Bucket, Key: upload.Key,
		ContentType: upload.ContentType,
		Credential: func() transfer.UploadCredential {
			credential := upload.CurrentCredential()
			return transfer.UploadCredential{
				AccessKeyID: credential.AccessKeyID, SecretAccessKey: credential.SecretAccessKey,
				SessionToken: credential.SessionToken, ExpiresAt: credential.ExpiresAt,
			}
		},
	}
}

func (item *Work) openSource(ctx context.Context) (*os.File, Changes, error) {
	file, err := os.Open(item.SourcePath)
	if err != nil {
		return nil, Changes{}, fmt.Errorf("open volume backup source: %w", err)
	}
	if item.Changes != nil {
		return file, *item.Changes, nil
	}
	changes, err := ChangeScan{
		Base: item.BaseEntries, Workers: CaptureWorkers(), LimitBytes: item.VolumeSizeBytes, Keep: DiscardBlock,
	}.Run(ctx, file, item.VolumeSizeBytes)
	if err != nil {
		return nil, Changes{}, errors.Join(err, fileio.Close(file, "volume backup source"))
	}
	return file, changes, nil
}

func CaptureWorkers() int {
	return min(maxCaptureWorkers, runtime.GOMAXPROCS(0))
}

const maxCaptureWorkers = 4
