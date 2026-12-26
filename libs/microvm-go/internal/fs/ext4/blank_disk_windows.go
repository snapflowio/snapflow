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

package ext4

import (
	"bytes"

	"github.com/diskfs/go-diskfs/backend"
)

type blankDisk struct {
	backend.Storage
	written map[int64]struct{}
}

func (disk *blankDisk) Writable() (backend.WritableFile, error) {
	writable, err := disk.Storage.Writable()
	if err != nil {
		return nil, err
	}
	return sparseWriter{WritableFile: writable, written: disk.written}, nil
}

type sparseWriter struct {
	backend.WritableFile
	written map[int64]struct{}
}

func (writer sparseWriter) WriteAt(content []byte, offset int64) (int, error) {
	blank := len(bytes.Trim(content, "\x00")) == 0
	if blank && !writer.overlaps(offset, int64(len(content))) {
		return len(content), nil
	}
	if !blank {
		for block := offset / BlockSize; block*BlockSize < offset+int64(len(content)); block++ {
			writer.written[block] = struct{}{}
		}
	}
	return writer.WritableFile.WriteAt(content, offset)
}

func (writer sparseWriter) overlaps(offset, length int64) bool {
	for block := offset / BlockSize; block*BlockSize < offset+length; block++ {
		if _, written := writer.written[block]; written {
			return true
		}
	}
	return false
}
