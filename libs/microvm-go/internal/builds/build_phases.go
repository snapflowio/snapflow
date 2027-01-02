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
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/moby/buildkit/client"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
)

const exportVertexPrefix = "exporting to "

type buildPhases struct {
	context     time.Duration
	builder     time.Duration
	cold        bool
	vm          builder.Phases
	daemonReady time.Duration
	solve       time.Duration
	export      time.Duration
	load        time.Duration
	convert     time.Duration
	push        time.Duration
	total       time.Duration
}

func (phases buildPhases) log(ctx context.Context, logger *slog.Logger, image string) {
	logger.InfoContext(
		ctx,
		"image build finished",
		"image", image,
		"builder_cold", phases.cold,
		"context_ms", phases.context.Milliseconds(),
		"builder_ms", phases.builder.Milliseconds(),
		"builder_image_ms", phases.vm.BuilderImage.Milliseconds(),
		"vm_prepare_ms", phases.vm.Prepare.Milliseconds(),
		"vm_launch_ms", phases.vm.Launch.Milliseconds(),
		"daemon_ready_ms", phases.daemonReady.Milliseconds(),
		"buildkit_solve_ms", max(phases.solve-phases.context-phases.export, 0).Milliseconds(),
		"buildkit_export_ms", phases.export.Milliseconds(),
		"output_load_ms", phases.load.Milliseconds(),
		"image_convert_ms", phases.convert.Milliseconds(),
		"push_ms", phases.push.Milliseconds(),
		"total_ms", phases.total.Milliseconds(),
	)
}

func (phases *buildPhases) observe(status *client.SolveStatus) {
	for _, vertex := range status.Vertexes {
		if strings.HasPrefix(vertex.Name, exportVertexPrefix) && vertex.Started != nil && vertex.Completed != nil {
			phases.export = vertex.Completed.Sub(*vertex.Started)
		}
	}
}
