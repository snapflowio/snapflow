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

package engine

import (
	"context"

	"github.com/snapflowio/microvm-go"
)

type Templates struct {
	engine *Engine
}

func (s Templates) Prepare(ctx context.Context, request microvm.CreateRequest) (string, error) {
	return s.engine.templates.Prepare(ctx, request)
}

func (s Templates) Keys(ctx context.Context) ([]string, error) {
	return s.engine.templates.PreparedKeys(ctx)
}

func (s Templates) Retain(keys []string) {
	s.engine.templates.Retain(keys)
}
