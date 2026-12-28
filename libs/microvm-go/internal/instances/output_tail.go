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

package instances

import "strings"

const (
	outputTailBytes     = 8192
	reportedOutputBytes = 4096
)

type outputTail struct {
	content []byte
}

func (t *outputTail) Write(content []byte) (int, error) {
	t.content = append(t.content, content[max(0, len(content)-outputTailBytes):]...)
	if excess := len(t.content) - outputTailBytes; excess > 0 {
		t.content = append(t.content[:0], t.content[excess:]...)
	}
	return len(content), nil
}

func (t *outputTail) String() string {
	text := string(t.content)
	return strings.TrimSpace(strings.ToValidUTF8(text[max(0, len(text)-reportedOutputBytes):], ""))
}
