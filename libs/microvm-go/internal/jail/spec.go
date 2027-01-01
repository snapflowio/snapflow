// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package jail

import (
	"errors"
	"fmt"
	"math"
	"path/filepath"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
)

var (
	ErrInvalidSpec  = errors.New("invalid jail spec")
	ErrRootIdentity = errors.New("jailed processes never run as root")
	ErrUnsupported  = errors.New("jailed VMMs require Linux")
)

type Spec struct {
	ID                string   `json:"id"`
	Root              string   `json:"root"`
	UID               uint32   `json:"uid"`
	GID               uint32   `json:"gid"`
	Executable        string   `json:"executable"`
	Arguments         []string `json:"arguments"`
	ReadOnly          []string `json:"readOnly"`
	Writable          []string `json:"writable"`
	Devices           []string `json:"devices"`
	Sysfs             bool     `json:"sysfs"`
	NetworkNamespace  string   `json:"networkNamespace"`
	OpenFiles         uint64   `json:"openFiles"`
	LockedMemoryBytes uint64   `json:"lockedMemoryBytes"`
	IsolateSiblings   bool     `json:"isolateSiblings"`
	Expendable        bool     `json:"expendable"`

	Name        string       `json:"name,omitempty"`
	IDSpan      uint32       `json:"idSpan,omitempty"`
	Filesystems []Filesystem `json:"filesystems,omitempty"`
	Directories []string     `json:"directories,omitempty"`
}

type Filesystem struct {
	Image    string `json:"image"`
	Target   string `json:"target"`
	ReadOnly bool   `json:"readOnly"`
	Discard  bool   `json:"discard"`
}

type Limits struct {
	CPUs                    int
	OfferedCPUs             int
	CPUWeight               uint64
	Share                   *microvm.CPUShare
	MemoryBytes             uint64
	MemoryThrottleBytes     uint64
	Tasks                   uint64
	DiskPaths               []string
	DiskBytesPerSecond      uint64
	DiskOperationsPerSecond uint64
}

func (spec Spec) Validate() error {
	if strings.TrimSpace(spec.ID) == "" {
		return fmt.Errorf("%w: id is required", ErrInvalidSpec)
	}
	if spec.UID == 0 || spec.GID == 0 {
		return ErrRootIdentity
	}
	paths := slices.Concat([]string{spec.Root, spec.Executable}, spec.ReadOnly, spec.Writable, spec.Devices, spec.Directories)
	for _, filesystem := range spec.Filesystems {
		paths = append(paths, filesystem.Image, filesystem.Target)
	}
	if spec.NetworkNamespace != "" {
		paths = append(paths, spec.NetworkNamespace)
	}
	for _, path := range paths {
		if !filepath.IsAbs(path) || filepath.Clean(path) != path {
			return fmt.Errorf("%w: %q must be an absolute clean path", ErrInvalidSpec, path)
		}
	}
	if len(spec.Filesystems) > 0 && spec.IDSpan == 0 {
		return fmt.Errorf("%w: a mounted filesystem needs a range of identities", ErrInvalidSpec)
	}
	if spec.IDSpan > 0 && spec.Name == "" {
		return fmt.Errorf("%w: a contained process needs a name", ErrInvalidSpec)
	}
	if max(spec.UID, spec.GID) > math.MaxUint32-spec.IDSpan {
		return fmt.Errorf("%w: the range of identities does not fit in 32 bits", ErrInvalidSpec)
	}
	if spec.OpenFiles == 0 {
		return fmt.Errorf("%w: an open file limit is required", ErrInvalidSpec)
	}
	return nil
}
