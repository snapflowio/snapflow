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

package main

import (
	"fmt"
	"io"
	"sync"
	"time"
)

type milestone struct {
	name  string
	after time.Duration
}

type timeline struct {
	startedAt  time.Time
	guard      sync.Mutex
	milestones []milestone
}

func newTimeline() *timeline {
	return &timeline{startedAt: time.Now()}
}

func (t *timeline) mark(name string) {
	t.guard.Lock()
	defer t.guard.Unlock()
	t.milestones = append(t.milestones, milestone{name: name, after: time.Since(t.startedAt)})
}

func (t *timeline) print(output io.Writer) error {
	t.guard.Lock()
	defer t.guard.Unlock()
	for _, reached := range t.milestones {
		if _, err := fmt.Fprintf(output, "%8d ms  %s\n", reached.after.Milliseconds(), reached.name); err != nil {
			return err
		}
	}
	return nil
}

type firstWrite struct {
	output io.Writer
	mark   func()
	once   sync.Once
}

func (w *firstWrite) Write(data []byte) (int, error) {
	w.once.Do(w.mark)
	return w.output.Write(data)
}
