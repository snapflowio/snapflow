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

package volumes

import (
	"context"
	"crypto/cipher"
	"errors"
	"fmt"
	"io"

	"github.com/klauspost/compress/zstd"
)

type BackupRequest struct {
	VolumeID    string
	ArtifactID  string
	DataKey     string
	HostMounted bool
}

type BackupResult struct {
	Manifest      BackupManifest
	PackSizeBytes int64
	ChangedBytes  int64
}

func (c volumeChanges) pack(ctx context.Context, source io.ReaderAt, pack io.Writer, request BackupRequest) (_ BackupResult, returnErr error) {
	if request.VolumeID == "" || request.ArtifactID == "" {
		return BackupResult{}, errors.New("backup volume and artifact identities are required")
	}
	aead, err := newAEAD(request.DataKey)
	if err != nil {
		return BackupResult{}, err
	}
	encoder, err := newEncoder()
	if err != nil {
		return BackupResult{}, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, encoder.Close())
	}()
	writer := packWriter{source: source, pack: pack, request: request, aead: aead, encoder: encoder}
	entries := make([]BackupEntry, 0, len(c.blocks))
	buffer := make([]byte, BlockSize)
	for _, block := range c.blocks {
		if err := ctx.Err(); err != nil {
			return BackupResult{}, err
		}
		entry := block.entry
		if block.changed {
			if entry, err = writer.write(entry, buffer[:blockLength(c.sizeBytes, entry.Index)]); err != nil {
				return BackupResult{}, err
			}
		}
		entries = append(entries, entry)
	}
	return BackupResult{
		Manifest: BackupManifest{
			FormatVersion: FormatVersion, VolumeID: request.VolumeID, ArtifactID: request.ArtifactID,
			VolumeSizeBytes: c.sizeBytes, BlockSizeBytes: BlockSize, HostMounted: request.HostMounted, Entries: entries,
		},
		PackSizeBytes: writer.writtenBytes,
		ChangedBytes:  c.changedBytes,
	}, nil
}

type packWriter struct {
	source       io.ReaderAt
	pack         io.Writer
	request      BackupRequest
	aead         cipher.AEAD
	encoder      *zstd.Encoder
	writtenBytes int64
}

func (w *packWriter) write(entry BackupEntry, content []byte) (BackupEntry, error) {
	if _, err := w.source.ReadAt(content, entry.Index*BlockSize); err != nil {
		return BackupEntry{}, fmt.Errorf("read captured volume block %d: %w", entry.Index, err)
	}
	if blockDigest(content) != entry.SHA256 {
		return BackupEntry{}, fmt.Errorf("captured volume block %d changed on the machine disk before it was packed", entry.Index)
	}
	sealed, err := sealChunk(w.aead, w.encoder, w.request.VolumeID, entry.Index, content)
	if err != nil {
		return BackupEntry{}, err
	}
	if _, err := w.pack.Write(sealed); err != nil {
		return BackupEntry{}, fmt.Errorf("write volume block %d to pack: %w", entry.Index, err)
	}
	entry.PackArtifactID = w.request.ArtifactID
	entry.Offset = w.writtenBytes
	entry.Length = int64(len(sealed))
	w.writtenBytes += entry.Length
	return entry, nil
}
