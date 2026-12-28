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

package gpu

import (
	"time"
)

type cardMark struct {
	BootID   string    `json:"bootId"`
	Reason   string    `json:"reason"`
	MarkedAt time.Time `json:"markedAt"`
}

type cardMarks struct {
	files *cardFiles[cardMark]
}

func newCardMarks(directory string) cardMarks {
	return cardMarks{files: &cardFiles[cardMark]{directory: directory}}
}

func (c cardMarks) add(address string, cause error) error {
	bootID, err := currentBootID()
	if err != nil {
		return err
	}
	return c.files.write(address, cardMark{BootID: bootID, Reason: cause.Error(), MarkedAt: time.Now().UTC()})
}

func (c cardMarks) list() (map[string]cardMark, error) {
	bootID, err := currentBootID()
	if err != nil {
		return nil, err
	}
	marked, err := c.files.list()
	if err != nil {
		return nil, err
	}
	for address, mark := range marked {
		if mark.BootID == bootID {
			continue
		}
		if err := c.files.remove(address); err != nil {
			return nil, err
		}
		delete(marked, address)
	}
	return marked, nil
}
