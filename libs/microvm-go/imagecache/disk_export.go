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

package imagecache

import (
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/ext4"
)

func alignDiskFile(path string) (int64, error) {
	info, err := os.Stat(path)
	if err != nil {
		return 0, fmt.Errorf("stat disk image: %w", err)
	}
	size := info.Size()
	aligned := ext4.AlignToBlock(size)
	if aligned != size {
		if err := os.Truncate(path, aligned); err != nil {
			return 0, fmt.Errorf("align disk image: %w", err)
		}
	}
	return aligned, nil
}
