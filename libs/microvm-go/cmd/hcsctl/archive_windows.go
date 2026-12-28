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

//go:build windows

package main

import (
	"archive/tar"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
)

const (
	proofArchiveBytes = 64 * bytesPerMiB
	proofArchiveFile  = "content.bin"
	proofFileMode     = 0o644
)

func writeProofArchive(output io.Writer) error {
	archive := tar.NewWriter(output)
	header := &tar.Header{Typeflag: tar.TypeReg, Name: proofArchiveFile, Mode: proofFileMode, Size: proofArchiveBytes}
	if err := archive.WriteHeader(header); err != nil {
		return fmt.Errorf("write the proof archive: %w", err)
	}
	if _, err := io.CopyN(archive, rand.Reader, proofArchiveBytes); err != nil {
		return errors.Join(fmt.Errorf("write the proof archive: %w", err), archive.Close())
	}
	return archive.Close()
}
