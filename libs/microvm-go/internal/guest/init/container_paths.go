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

//go:build linux

package guestinit

import (
	"path/filepath"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/guest/control"
)

const (
	podRuntimeRoot      = "/run/snapflow/pod"
	filesImageMountPath = "/run/snapflow/files"
	containerRootfsName = "rootfs"
	containerLowerName  = "lower"
	containerMountsName = "mounts"
	containerFilesName  = "files"
	overlayUpperName    = "upper"
	overlayWorkName     = "work"
)

type containerPaths struct {
	name string
}

func (paths containerPaths) directory() string {
	return filepath.Join(podRuntimeRoot, paths.name)
}

func (paths containerPaths) rootfs() string {
	return filepath.Join(paths.directory(), containerRootfsName)
}

func (paths containerPaths) lower() string {
	return filepath.Join(paths.directory(), containerLowerName)
}

func (paths containerPaths) mount(index int) string {
	return filepath.Join(paths.directory(), containerMountsName, strconv.Itoa(index))
}

func (paths containerPaths) file(index int) string {
	return filepath.Join(guestcontrol.PodOverlayMountPath, paths.name, containerFilesName, strconv.Itoa(index))
}

func (paths containerPaths) upper() string {
	return filepath.Join(guestcontrol.PodOverlayMountPath, paths.name, overlayUpperName)
}

func (paths containerPaths) work() string {
	return filepath.Join(guestcontrol.PodOverlayMountPath, paths.name, overlayWorkName)
}
