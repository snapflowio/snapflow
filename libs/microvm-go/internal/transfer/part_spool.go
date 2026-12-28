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

package transfer

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	bufferedPartSizeBytes = minimumStreamPartSizeBytes
	spoolFilePattern      = "upload-part-*"
	spoolSubject          = "upload part spool"
)

var errSpoolDirectoryMissing = errors.New("object stream needs a spool directory for parts this large")

type partSpool struct {
	sizeBytes int64
	memory    []byte
	file      *os.File
	count     int64
}

func newPartSpool(directory string, sizeBytes int64) (*partSpool, error) {
	if sizeBytes <= bufferedPartSizeBytes {
		return &partSpool{sizeBytes: sizeBytes, memory: make([]byte, sizeBytes)}, nil
	}
	if directory == "" {
		return nil, errSpoolDirectoryMissing
	}
	file, err := os.CreateTemp(directory, spoolFilePattern)
	if err != nil {
		return nil, fmt.Errorf("create %s: %w", spoolSubject, err)
	}
	return &partSpool{sizeBytes: sizeBytes, file: file}, nil
}

func (spool *partSpool) fill(content io.Reader) (bool, error) {
	if spool.file == nil {
		count, err := io.ReadFull(content, spool.memory)
		spool.count = int64(count)
		return contentEnded(err)
	}
	if _, err := spool.file.Seek(0, io.SeekStart); err != nil {
		return false, fmt.Errorf("rewind %s: %w", spoolSubject, err)
	}
	count, err := io.CopyN(spool.file, content, spool.sizeBytes)
	spool.count = count
	return contentEnded(err)
}

func contentEnded(err error) (bool, error) {
	switch {
	case err == nil:
		return false, nil
	case errors.Is(err, io.EOF), errors.Is(err, io.ErrUnexpectedEOF):
		return true, nil
	default:
		return false, fmt.Errorf("read object content: %w", err)
	}
}

func (spool *partSpool) body() io.ReadSeeker {
	if spool.file == nil {
		return bytes.NewReader(spool.memory[:spool.count])
	}
	return io.NewSectionReader(spool.file, 0, spool.count)
}

func (spool *partSpool) release() error {
	if spool.file == nil {
		return nil
	}
	return errors.Join(
		fileio.Close(spool.file, spoolSubject),
		fileio.Remove(spool.file.Name(), spoolSubject),
	)
}
