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

package vm

import "context"

const workingSetUnsupported = "restored guest memory working sets require memory snapshots, which the Host Compute Service backend does not provide"

func (l *Launcher) PrefetchWorkingSet(ctx context.Context, instanceID, _ string) {
	l.logger.WarnContext(ctx, workingSetUnsupported, "instance_id", instanceID)
}

func (l *Launcher) RecordWorkingSet(ctx context.Context, instanceID string, _ int) {
	l.logger.WarnContext(ctx, workingSetUnsupported, "instance_id", instanceID)
}
