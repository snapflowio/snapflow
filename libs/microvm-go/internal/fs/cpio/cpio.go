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

package cpio

import "io/fs"

const (
	magic           = "070701"
	trailerName     = "TRAILER!!!"
	headerFields    = 13
	headerFieldSize = 8
	headerBytes     = len(magic) + headerFields*headerFieldSize
	alignment       = 4
	modeField       = 1
	linksField      = 4
	sizeField       = 6
	nameField       = 11
	typeMask        = 0o170000
	directoryType   = 0o040000
	regularFileType = 0o100000
	directoryLinks  = 2
	fileLinks       = 1
)

type Header struct {
	Name string
	Mode fs.FileMode
	Size int64
}

func padding(length int64) int64 {
	return (alignment - length%alignment) % alignment
}
