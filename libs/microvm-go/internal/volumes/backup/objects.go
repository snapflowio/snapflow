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
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

type Object struct {
	ArtifactID string
	URL        func() string
	DataKey    string
}

type Published struct {
	VolumeSizeBytes       int64
	PackSizeBytes         int64
	ManifestSizeBytes     int64
	ChangedBytes          int64
	HostMounted           bool
	ReferencedArtifactIDs []string
}

type RestoreObjects struct {
	VolumeID                string
	Manifest                Manifest
	Packs                   []Object
	ExpectedVolumeSizeBytes int64
	DestinationPath         string
}

func (r Remote) FetchManifest(ctx context.Context, object Object, volumeID string, maxVolumeSizeBytes int64) (Manifest, error) {
	sealed, err := r.Get(ctx, object.URL, manifestSizeLimit(maxVolumeSizeBytes))
	if err != nil {
		return Manifest{}, fmt.Errorf("fetch backup manifest %s: %w", object.ArtifactID, err)
	}
	return OpenManifest(sealed, object.DataKey, volumeID, object.ArtifactID, maxVolumeSizeBytes)
}

func (r Remote) LoadBases(ctx context.Context, work []*Work) error {
	for _, item := range work {
		if item.Base == nil {
			continue
		}
		base, err := r.FetchManifest(ctx, ObjectOf(*item.Base), item.VolumeID, item.VolumeSizeBytes)
		if err != nil {
			return err
		}
		item.BaseEntries = make(map[int64]Entry, len(base.Entries))
		for _, entry := range base.Entries {
			item.BaseEntries[entry.Index] = entry
		}
	}
	return nil
}

func (r Remote) PublishBackup(ctx context.Context, item *Work) (Published, error) {
	result, err := r.streamPack(ctx, item)
	if err != nil {
		return Published{}, fmt.Errorf("upload backup pack: %w", err)
	}
	sealed, err := SealManifest(result.Manifest, item.DataKey)
	if err != nil {
		return Published{}, err
	}
	if err := r.Put(ctx, item.ManifestUploadURL, bytes.NewReader(sealed), int64(len(sealed))); err != nil {
		return Published{}, fmt.Errorf("upload backup manifest: %w", err)
	}
	return Published{
		VolumeSizeBytes:       result.Manifest.VolumeSizeBytes,
		PackSizeBytes:         result.PackSizeBytes,
		ManifestSizeBytes:     int64(len(sealed)),
		ChangedBytes:          result.ChangedBytes,
		HostMounted:           result.Manifest.HostMounted,
		ReferencedArtifactIDs: result.Manifest.ReferencedArtifactIDs(),
	}, nil
}

func (r Remote) streamPack(ctx context.Context, item *Work) (result PackResult, returnErr error) {
	source, changes, err := item.openSource(ctx)
	if err != nil {
		return PackResult{}, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(source, "volume backup source"))
	}()
	request := PackRequest{VolumeID: item.VolumeID, ArtifactID: item.ArtifactID, DataKey: item.DataKey, HostMounted: r.hostMounted}
	err = r.uploader.Stream(ctx, UploadTarget(item.PackUpload), changes.maximumPackBytes(), item.WorkDir, func(ctx context.Context, pack io.Writer) error {
		packed, err := changes.pack(ctx, source, pack, request)
		result = packed
		return err
	})
	return result, err
}

func (r Remote) RestoreBackup(ctx context.Context, request RestoreObjects) error {
	packs := make(map[string]Pack, len(request.Packs))
	for _, object := range request.Packs {
		if _, exists := packs[object.ArtifactID]; exists {
			return fmt.Errorf("backup pack %s is provided more than once", object.ArtifactID)
		}
		ranges, err := r.Ranges(object.URL)
		if err != nil {
			return fmt.Errorf("backup pack %s: %w", object.ArtifactID, err)
		}
		packs[object.ArtifactID] = Pack{DataKey: object.DataKey, Ranges: ranges}
	}
	return Restore(ctx, request.DestinationPath, RestoreRequest{
		VolumeID: request.VolumeID, Manifest: request.Manifest, Packs: packs,
		ExpectedVolumeSizeBytes: request.ExpectedVolumeSizeBytes,
	})
}
