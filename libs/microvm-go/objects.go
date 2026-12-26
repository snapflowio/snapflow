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

package microvm

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"path"
	"strings"
)

const (
	MinimumObjectPartBytes = int64(5 << 20)
	MaximumObjectPartBytes = int64(128 << 20)
	MaximumObjectParts     = 10000
	objectDigestBytes      = 32
	currentDirectory       = "."
	parentDirectory        = ".."
)

type ObjectPartURL func(ctx context.Context, partNumber int) (string, error)

type ObjectStreamTarget struct {
	PartURL      ObjectPartURL
	PartBytes    int64
	MaximumBytes int64
	Recipient    string
}

type ObjectPart struct {
	Number int
	ETag   string
}

type ObjectReceipt struct {
	SizeBytes int64
	SHA256    string
	Parts     []ObjectPart
}

type ObjectStreamSource struct {
	URL       string
	SizeBytes int64
	SHA256    string
	FileKey   []byte
}

type ExecToObjectRequest struct {
	Exec   ExecRequest
	Gzip   bool
	Target ObjectStreamTarget
	Log    io.Writer
}

type ExecFromObjectRequest struct {
	Exec   ExecRequest
	Gunzip bool
	Source ObjectStreamSource
	Log    io.Writer
}

type VolumeArchive struct {
	Path    string `json:"path"`
	Quiesce bool   `json:"quiesce"`
}

type ArchiveToObjectRequest struct {
	Volume VolumeArchive
	Target ObjectStreamTarget
}

type ExtractFromObjectRequest struct {
	Path   string
	Source ObjectStreamSource
}

func (u ObjectStreamTarget) Validate() error {
	if u.PartURL == nil {
		return errors.New("an object upload needs a part URL source")
	}
	if u.PartBytes < MinimumObjectPartBytes || u.PartBytes > MaximumObjectPartBytes {
		return fmt.Errorf("object part size %d is outside %d-%d bytes", u.PartBytes, MinimumObjectPartBytes, MaximumObjectPartBytes)
	}
	if u.MaximumBytes <= 0 || u.MaximumBytes > u.PartBytes*MaximumObjectParts {
		return fmt.Errorf("object size limit %d does not fit %d parts of %d bytes", u.MaximumBytes, MaximumObjectParts, u.PartBytes)
	}
	return nil
}

func (d ObjectStreamSource) Validate() error {
	if d.SizeBytes < 0 {
		return errors.New("an object download needs a size")
	}
	if d.SHA256 == "" {
		return nil
	}
	digest, err := hex.DecodeString(d.SHA256)
	if err != nil || len(digest) != objectDigestBytes || strings.ToLower(d.SHA256) != d.SHA256 {
		return errors.New("an object digest must be a lowercase SHA-256 digest")
	}
	return nil
}

func (a VolumeArchive) Validate() error {
	if !IsCleanRelativePath(a.Path) {
		return fmt.Errorf("volume path %q must be a clean relative path inside the data volume", a.Path)
	}
	return nil
}

func IsCleanRelativePath(value string) bool {
	return !path.IsAbs(value) && path.Clean(value) == value && value != currentDirectory && value != parentDirectory &&
		!strings.HasPrefix(value, parentDirectory+"/") && !strings.ContainsRune(value, 0)
}
