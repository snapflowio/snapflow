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
	"fmt"
	"strings"
)

const (
	buildLogHeadBytes     = 1 << 20
	buildLogTailBytes     = 7 << 20
	buildLogBudgetBytes   = buildLogHeadBytes + buildLogTailBytes
	buildLogOmittedNotice = "\n[snapflow] %d bytes of build output omitted\n"
)

type boundedLog struct {
	head    []byte
	tail    []byte
	next    int
	wrapped bool
	written int64
}

func (log *boundedLog) Write(data []byte) (int, error) {
	written := len(data)
	log.written += int64(written)
	if room := buildLogHeadBytes - len(log.head); room > 0 {
		taken := min(room, len(data))
		log.head = append(log.head, data[:taken]...)
		data = data[taken:]
	}
	if len(data) == 0 {
		return written, nil
	}
	if log.tail == nil {
		log.tail = make([]byte, buildLogTailBytes)
	}
	if len(data) >= len(log.tail) {
		copy(log.tail, data[len(data)-len(log.tail):])
		log.next = 0
		log.wrapped = true
		return written, nil
	}
	copied := copy(log.tail[log.next:], data)
	copy(log.tail, data[copied:])
	if log.next+len(data) >= len(log.tail) {
		log.wrapped = true
	}
	log.next = (log.next + len(data)) % len(log.tail)
	return written, nil
}

func (log *boundedLog) String() string {
	retained := len(log.head) + log.next
	if log.wrapped {
		retained = len(log.head) + len(log.tail)
	}
	omitted := log.written - int64(retained)
	notice := ""
	if omitted > 0 {
		notice = fmt.Sprintf(buildLogOmittedNotice, omitted)
	}
	var content strings.Builder
	content.Grow(retained + len(notice))
	content.Write(log.head)
	content.WriteString(notice)
	if log.wrapped {
		content.Write(log.tail[log.next:])
	}
	content.Write(log.tail[:log.next])
	return content.String()
}
