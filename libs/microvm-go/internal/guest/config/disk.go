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

package guestconfig

import "strconv"

const (
	ConfigDiskSerial       = "config"
	OverlayDiskSerial      = "overlay"
	DockerDiskSerial       = "docker"
	BuilderStateDiskSerial = "builder-state"
	GPUDriverDiskSerial    = "gpu-driver"
	imageDiskSerialPrefix  = "image-"
	volumeDiskSerialPrefix = "volume-"
	bundleDiskSerialPrefix = "bundle-"
)

func ImageDiskSerial(index int) string {
	return imageDiskSerialPrefix + strconv.Itoa(index)
}

func VolumeDiskSerial(index int) string {
	return volumeDiskSerialPrefix + strconv.Itoa(index)
}

func BundleDiskSerial(index int) string {
	return bundleDiskSerialPrefix + strconv.Itoa(index)
}
