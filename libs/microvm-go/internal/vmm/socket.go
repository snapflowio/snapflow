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

package vmm

import (
	"context"
	"net"
	"time"
)

const socketProbeTimeout = 100 * time.Millisecond

func IsSocketInUse(ctx context.Context, path string) bool {
	probeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), socketProbeTimeout)
	defer cancel()
	return socketAcceptsConnections(probeCtx, path)
}

func socketAcceptsConnections(ctx context.Context, path string) bool {
	connection, err := (&net.Dialer{}).DialContext(ctx, "unix", path)
	if err != nil {
		return false
	}
	return connection.Close() == nil
}
