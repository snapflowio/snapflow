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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/ext4"
	"github.com/snapflowio/microvm-go/imagecache"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
)

const (
	erofsScratchFile            = "erofs-scratch.ext4"
	erofsBuildDisks             = 2
	erofsDiskSlackBits          = 4
	erofsDiskSlack              = 256 << 20
	erofsBuildBaseTimeout       = 5 * time.Minute
	erofsBuildMinimumThroughput = 16 << 20
)

var errErofsStreamAbandoned = errors.New("the utility VM stopped reading the root filesystem stream")

type erofsBuilder struct {
	backend *Backend
}

func (builder erofsBuilder) ContentCapacity() int64 {
	diskBytes := builder.backend.admission.Available().DiskGiB * bytesPerGiB / erofsBuildDisks
	return max(0, (diskBytes-erofsDiskSlack)*(1<<erofsDiskSlackBits)/(1<<erofsDiskSlackBits+1))
}

func (builder erofsBuilder) BuildErofs(ctx context.Context, build imagecache.ErofsBuild) (int64, error) {
	diskBytes := ext4.AlignToBlock(build.ContentLimit + build.ContentLimit>>erofsDiskSlackBits + erofsDiskSlack)
	if err := createSparseDisk(build.DiskPath, diskBytes); err != nil {
		return 0, err
	}
	scratch := filepath.Join(build.WorkDir, erofsScratchFile)
	if err := ext4.Format(ctx, scratch, diskBytes); err != nil {
		return 0, fmt.Errorf("create the EROFS build scratch disk: %w", err)
	}
	input, output := io.Pipe()
	streamed := make(chan error, 1)
	go func() {
		err := build.Stream(output)
		output.CloseWithError(err)
		streamed <- err
	}()
	result, buildErr := builder.backend.maintainFilesystem(ctx, filesystemMaintenance{
		operation: fsmaintenance.OperationBuildErofs,
		target:    build.DiskPath,
		scratch:   scratch,
		diskGiB:   bytesToGiBCeil(erofsBuildDisks * diskBytes),
		header:    http.Header{fsmaintenance.FilesystemUUIDHeader: []string{build.FilesystemUUID}},
		body:      input,
		timeout:   erofsBuildTimeout(build.ContentLimit),
	})
	input.CloseWithError(errErofsStreamAbandoned)
	streamErr := <-streamed
	if errors.Is(streamErr, errErofsStreamAbandoned) {
		streamErr = nil
	}
	if err := errors.Join(streamErr, buildErr); err != nil {
		return 0, err
	}
	if result.ImageBytes <= 0 || result.ImageBytes > diskBytes {
		return 0, fmt.Errorf("the utility VM reported an EROFS image of %d bytes on a %d-byte disk", result.ImageBytes, diskBytes)
	}
	if err := os.Truncate(build.DiskPath, result.ImageBytes); err != nil {
		return 0, fmt.Errorf("trim the EROFS image: %w", err)
	}
	if err := errors.Join(restoreDaemonOwnership(build.DiskPath), os.Chmod(build.DiskPath, filemode.SharedFile)); err != nil {
		return 0, fmt.Errorf("finish the EROFS image: %w", err)
	}
	return result.ImageBytes, nil
}

func createSparseDisk(path string, sizeBytes int64) error {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, filemode.PrivateFile)
	if err != nil {
		return fmt.Errorf("create the EROFS output disk: %w", err)
	}
	if err := file.Truncate(sizeBytes); err != nil {
		return errors.Join(fmt.Errorf("size the EROFS output disk: %w", err), resourcecleanup.Close(file, "EROFS output disk"))
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close the EROFS output disk: %w", err)
	}
	return nil
}

func erofsBuildTimeout(contentLimit int64) time.Duration {
	return erofsBuildBaseTimeout + time.Duration(contentLimit/erofsBuildMinimumThroughput)*time.Second
}
