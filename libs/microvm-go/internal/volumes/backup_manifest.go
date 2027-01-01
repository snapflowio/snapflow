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
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
)

const (
	FormatVersion = 1

	maxManifestEntryBytes = 256
	manifestEnvelopeBytes = 64 << 10
)

type BackupManifest struct {
	FormatVersion   int           `json:"formatVersion"`
	VolumeID        string        `json:"volumeId"`
	ArtifactID      string        `json:"artifactId"`
	VolumeSizeBytes int64         `json:"volumeSizeBytes"`
	BlockSizeBytes  int64         `json:"blockSizeBytes"`
	HostMounted     bool          `json:"hostMounted,omitempty"`
	Entries         []BackupEntry `json:"entries"`
}

type BackupEntry struct {
	Index          int64  `json:"index"`
	SHA256         string `json:"sha256"`
	PackArtifactID string `json:"packArtifactId"`
	Offset         int64  `json:"offset"`
	Length         int64  `json:"length"`
}

func (m BackupManifest) ReferencedArtifactIDs() []string {
	ids := make([]string, 0)
	seen := make(map[string]struct{})
	for _, entry := range m.Entries {
		if _, exists := seen[entry.PackArtifactID]; exists {
			continue
		}
		seen[entry.PackArtifactID] = struct{}{}
		ids = append(ids, entry.PackArtifactID)
	}
	slices.Sort(ids)
	return ids
}

func (m BackupManifest) dataBytes() int64 {
	var total int64
	for _, entry := range m.Entries {
		total += blockLength(m.VolumeSizeBytes, entry.Index)
	}
	return total
}

func blockCount(volumeSizeBytes int64) int64 {
	return (volumeSizeBytes + BlockSize - 1) / BlockSize
}

func blockLength(volumeSizeBytes, index int64) int64 {
	return min(BlockSize, volumeSizeBytes-index*BlockSize)
}

func manifestSizeLimit(volumeSizeBytes int64) int64 {
	return manifestEnvelopeBytes + blockCount(volumeSizeBytes)*maxManifestEntryBytes
}

func SealBackupManifest(manifest BackupManifest, dataKey string) ([]byte, error) {
	if err := manifest.validate(); err != nil {
		return nil, err
	}
	aead, err := newAEAD(dataKey)
	if err != nil {
		return nil, err
	}
	encoded, err := json.Marshal(manifest)
	if err != nil {
		return nil, fmt.Errorf("encode backup manifest: %w", err)
	}
	encoder, err := newEncoder()
	if err != nil {
		return nil, err
	}
	compressed := encoder.EncodeAll(encoded, nil)
	if err := encoder.Close(); err != nil {
		return nil, fmt.Errorf("close backup manifest compressor: %w", err)
	}
	return aead.Seal(nil, nil, compressed, manifestAAD(manifest.VolumeID, manifest.ArtifactID)), nil
}

func OpenBackupManifest(sealed []byte, dataKey, volumeID, artifactID string, maxVolumeSizeBytes int64) (BackupManifest, error) {
	if maxVolumeSizeBytes <= 0 {
		return BackupManifest{}, errors.New("maximum backup volume size must be positive")
	}
	aead, err := newAEAD(dataKey)
	if err != nil {
		return BackupManifest{}, err
	}
	compressed, err := aead.Open(nil, nil, sealed, manifestAAD(volumeID, artifactID))
	if err != nil {
		return BackupManifest{}, fmt.Errorf("authenticate backup manifest %s: %w", artifactID, err)
	}
	decoder, err := newDecoder(manifestSizeLimit(maxVolumeSizeBytes))
	if err != nil {
		return BackupManifest{}, err
	}
	defer decoder.Close()
	encoded, err := decoder.DecodeAll(compressed, nil)
	if err != nil {
		return BackupManifest{}, fmt.Errorf("decompress backup manifest %s: %w", artifactID, err)
	}
	jsonDecoder := json.NewDecoder(bytes.NewReader(encoded))
	jsonDecoder.DisallowUnknownFields()
	var manifest BackupManifest
	if err := jsonDecoder.Decode(&manifest); err != nil {
		return BackupManifest{}, fmt.Errorf("decode backup manifest %s: %w", artifactID, err)
	}
	if manifest.VolumeID != volumeID || manifest.ArtifactID != artifactID {
		return BackupManifest{}, fmt.Errorf("backup manifest %s does not describe the requested volume backup", artifactID)
	}
	if manifest.VolumeSizeBytes > maxVolumeSizeBytes {
		return BackupManifest{}, fmt.Errorf("backup manifest %s describes %d bytes, more than %d", artifactID, manifest.VolumeSizeBytes, maxVolumeSizeBytes)
	}
	if err := manifest.validate(); err != nil {
		return BackupManifest{}, err
	}
	return manifest, nil
}

func (m BackupManifest) validate() error {
	if m.FormatVersion != FormatVersion {
		return fmt.Errorf("backup manifest format %d is not supported", m.FormatVersion)
	}
	if m.VolumeID == "" || m.ArtifactID == "" {
		return errors.New("backup manifest must name its volume and artifact")
	}
	if m.BlockSizeBytes != BlockSize {
		return fmt.Errorf("backup manifest block size %d must be %d", m.BlockSizeBytes, BlockSize)
	}
	if m.VolumeSizeBytes <= 0 {
		return errors.New("backup manifest volume size must be positive")
	}
	blocks := blockCount(m.VolumeSizeBytes)
	previous := int64(-1)
	for _, entry := range m.Entries {
		if entry.Index <= previous || entry.Index >= blocks {
			return fmt.Errorf("backup manifest block index %d is out of order or range", entry.Index)
		}
		previous = entry.Index
		if err := entry.validate(); err != nil {
			return err
		}
	}
	return nil
}

func (e BackupEntry) validate() error {
	if digest, err := hex.DecodeString(e.SHA256); err != nil || len(digest) != sha256.Size {
		return fmt.Errorf("backup manifest block %d has an invalid SHA-256", e.Index)
	}
	if e.PackArtifactID == "" {
		return fmt.Errorf("backup manifest block %d names no pack", e.Index)
	}
	if e.Offset < 0 || e.Length <= 0 || e.Length > maxChunkBytes {
		return fmt.Errorf("backup manifest block %d has an invalid pack range", e.Index)
	}
	return nil
}
