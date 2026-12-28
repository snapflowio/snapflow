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

package volumes

import (
	"os"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

func forEachDataBlock(file *os.File, sizeBytes int64, visit func(index int64) error) error {
	next := int64(0)
	for offset := int64(0); offset < sizeBytes; {
		ranges, more, err := fileio.AllocatedRanges(file, offset, sizeBytes-offset)
		if err != nil {
			return err
		}
		for _, data := range ranges {
			end := min(data.Offset+data.Length, sizeBytes)
			last := (end - 1) / BlockSize
			for index := max(next, data.Offset/BlockSize); index <= last; index++ {
				if err := visit(index); err != nil {
					return err
				}
			}
			next = last + 1
			offset = end
		}
		if !more {
			return nil
		}
	}
	return nil
}
