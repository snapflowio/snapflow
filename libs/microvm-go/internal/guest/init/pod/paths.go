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

package pod

import (
	"path/filepath"
	"strconv"

	guestcontrol "github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
)

const (
	podRuntimeRoot      = "/run/snapflow/pod"
	filesImageMountPath = "/run/snapflow/files"
	containerRootfsName = "rootfs"
	containerLowerName  = "lower"
	containerMountsName = "mounts"
	containerFilesName  = "files"
)

type ContainerPaths struct {
	Name string
}

func (paths ContainerPaths) directory() string {
	return filepath.Join(podRuntimeRoot, paths.Name)
}

func (paths ContainerPaths) rootfs() string {
	return filepath.Join(paths.directory(), containerRootfsName)
}

func (paths ContainerPaths) Lower() string {
	return filepath.Join(paths.directory(), containerLowerName)
}

func (paths ContainerPaths) mount(index int) string {
	return filepath.Join(paths.directory(), containerMountsName, strconv.Itoa(index))
}

func (paths ContainerPaths) file(index int) string {
	return filepath.Join(guestcontrol.PodOverlayMountPath, paths.Name, containerFilesName, strconv.Itoa(index))
}

func (paths ContainerPaths) Upper() string {
	return filepath.Join(guestcontrol.PodOverlayMountPath, paths.Name, mounts.OverlayUpperName)
}

func (paths ContainerPaths) work() string {
	return filepath.Join(guestcontrol.PodOverlayMountPath, paths.Name, mounts.OverlayWorkName)
}
