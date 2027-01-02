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

package sourcetree

import (
	"errors"
	"io/fs"
	"syscall"

	"github.com/snapflowio/microvm-go"
)

func InvalidContextf(format string, args ...any) error {
	return microvm.Errorf(microvm.CodeInvalidBuildContext, operationPrepareContext, format, args...)
}

func contextEntryError(err error) error {
	if errors.Is(err, microvm.ErrInvalidBuildContext) {
		return err
	}
	var pathErr *fs.PathError
	if !errors.As(err, &pathErr) {
		return err
	}
	var errno syscall.Errno
	if errors.As(pathErr.Err, &errno) && !archiveShapedErrno(errno) {
		return err
	}
	return &microvm.Error{Code: microvm.CodeInvalidBuildContext, Op: operationPrepareContext, Err: err}
}

func archiveShapedErrno(errno syscall.Errno) bool {
	switch errno {
	case syscall.ELOOP, syscall.ENOTDIR, syscall.EEXIST, syscall.EISDIR:
		return true
	default:
		return false
	}
}

const contextParentDirMode = 0o755

const gzipMagic = "\x1f\x8b"

const ArchiveRootEntry = "."

const DockerfileName = "Dockerfile"

const operationPrepareContext = "prepare build context"

const OperationBuildImage = "build image"
