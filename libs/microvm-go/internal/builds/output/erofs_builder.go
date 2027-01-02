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

package output

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

const (
	erofsScratchFile   = "erofs-scratch.ext4"
	erofsBuildDisks    = 2
	erofsDiskSlackBits = 4
	erofsDiskSlack     = 256 << 20
)

var errErofsStreamAbandoned = errors.New("the utility VM stopped reading the root filesystem stream")

type ErofsBuilder struct {
	admission *admission.Controller
	reclaim   admission.ReclaimFunc
	maintain  blockstore.Maintainer
}

func NewErofsBuilder(controller *admission.Controller, reclaim admission.ReclaimFunc, maintain blockstore.Maintainer) ErofsBuilder {
	return ErofsBuilder{admission: controller, reclaim: reclaim, maintain: maintain}
}

func erofsDiskBytes(contentLimit int64) int64 {
	return ext4.AlignToBlock(contentLimit + contentLimit>>erofsDiskSlackBits + erofsDiskSlack)
}

func (builder ErofsBuilder) ContentCapacity(ctx context.Context, wanted int64) int64 {
	builder.reclaim(ctx, admission.DiskGiB(erofsBuildDisks*erofsDiskBytes(wanted)))
	diskBytes := builder.admission.Available().DiskGiB * units.GiB / erofsBuildDisks
	return max(0, (diskBytes-erofsDiskSlack)*(1<<erofsDiskSlackBits)/(1<<erofsDiskSlackBits+1))
}

func (builder ErofsBuilder) Build(ctx context.Context, build erofs.BuildRequest) (int64, error) {
	diskBytes := erofsDiskBytes(build.ContentLimit)
	if err := fileio.CreateSparse(build.DiskPath, diskBytes, os.O_EXCL); err != nil {
		return 0, fmt.Errorf("create the EROFS output disk: %w", err)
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
	result, buildErr := builder.maintain.MaintainFilesystem(ctx, blockstore.Maintenance{
		Operation: fsmaintenance.OperationBuildErofs,
		Target:    build.DiskPath,
		Scratch:   scratch,
		DiskGiB:   admission.DiskGiB(erofsBuildDisks * diskBytes),
		Header:    http.Header{fsmaintenance.FilesystemUUIDHeader: []string{build.FilesystemUUID}},
		Body:      input,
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
	if err := errors.Join(fileio.ReclaimOwnership(build.DiskPath), os.Chmod(build.DiskPath, fileio.SharedFile)); err != nil {
		return 0, fmt.Errorf("finish the EROFS image: %w", err)
	}
	return result.ImageBytes, nil
}
