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

package builds

import (
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/tonistiigi/fsutil"
)

type localMounts struct {
	trees map[string]fsutil.FS
	roots []*os.Root
}

func openLocalMounts(directories map[string]string) (localMounts, error) {
	mounts := localMounts{trees: make(map[string]fsutil.FS, len(directories))}
	for name, directory := range directories {
		root, err := os.OpenRoot(directory)
		if err != nil {
			return localMounts{}, errors.Join(fmt.Errorf("open build directory %s: %w", name, err), mounts.close())
		}
		mounts.roots = append(mounts.roots, root)
		mounts.trees[name] = fsutil.NewRootFS(fsutil.NewRoot(root))
	}
	return mounts, nil
}

func (mounts localMounts) close() error {
	errs := make([]error, 0, len(mounts.roots))
	for _, root := range mounts.roots {
		errs = append(errs, fileio.Close(root, "build directory"))
	}
	return errors.Join(errs...)
}
