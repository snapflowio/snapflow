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
	"net"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
)

type Instances struct {
	engine *Engine
}

func (s Instances) Create(ctx context.Context, request microvm.CreateRequest) (string, error) {
	return s.engine.manager.Create(ctx, request)
}

func (s Instances) Admit(ctx context.Context, id string, generation int) error {
	return s.engine.manager.Admit(ctx, id, generation)
}

func (s Instances) Start(ctx context.Context, id string, request microvm.StartRequest) error {
	return s.engine.manager.Start(ctx, id, request)
}

func (s Instances) Stop(ctx context.Context, id string, request microvm.StopRequest) error {
	return s.engine.manager.Stop(ctx, id, request)
}

func (s Instances) VerifyConfinement(ctx context.Context, id string) error {
	return s.engine.manager.VerifyConfinement(ctx, id)
}

func (s Instances) Pause(ctx context.Context, id string) error {
	return s.engine.manager.Pause(ctx, id)
}

func (s Instances) Resume(ctx context.Context, id string) error {
	return s.engine.manager.Resume(ctx, id)
}

func (s Instances) Exec(ctx context.Context, id string, request microvm.ExecRequest, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	return s.engine.manager.Exec(ctx, id, request, streams)
}

func (s Instances) ExecToObject(ctx context.Context, id string, request microvm.ExecToObjectRequest) (microvm.ObjectReceipt, error) {
	return s.engine.manager.ExecToObject(ctx, id, request)
}

func (s Instances) ExecFromObject(ctx context.Context, id string, request microvm.ExecFromObjectRequest) error {
	return s.engine.manager.ExecFromObject(ctx, id, request)
}

func (s Instances) ArchiveToObject(ctx context.Context, id string, request microvm.ArchiveToObjectRequest) (microvm.ObjectReceipt, error) {
	return s.engine.manager.ArchiveToObject(ctx, id, request)
}

func (s Instances) ExtractFromObject(ctx context.Context, id string, request microvm.ExtractFromObjectRequest) error {
	return s.engine.manager.ExtractFromObject(ctx, id, request)
}

func (s Instances) Standby(ctx context.Context, id string) error {
	return s.engine.manager.Standby(ctx, id)
}

func (s Instances) Resize(ctx context.Context, id string, request microvm.ResizeRequest) error {
	return s.engine.manager.Resize(ctx, id, request)
}

func (s Instances) Fork(ctx context.Context, id string, request microvm.ForkRequest) (string, error) {
	return s.engine.manager.Fork(ctx, id, request)
}

func (s Instances) Destroy(ctx context.Context, id string) error {
	return s.engine.manager.Destroy(ctx, id)
}

func (s Instances) MarkReleasing(id string) (unmark func()) {
	return s.engine.manager.MarkReleasing(id)
}

func (s Instances) Info(ctx context.Context, id string) (microvm.Info, error) {
	return s.engine.manager.Info(ctx, id)
}

func (s Instances) WorkloadExit(ctx context.Context, id string) (*guest.Termination, error) {
	return s.engine.manager.WorkloadExit(ctx, id)
}

func (s Instances) StatusChanged() <-chan struct{} {
	return s.engine.manager.StatusChanged()
}

func (s Instances) Observe(ctx context.Context, id string) (microvm.Observation, error) {
	return s.engine.manager.Observe(ctx, id)
}

func (s Instances) List(ctx context.Context) ([]microvm.Observation, error) {
	return s.engine.manager.List(ctx)
}

func (s Instances) Logs(ctx context.Context, id string, cursor microvm.LogCursor) (microvm.LogStream, error) {
	return s.engine.manager.Logs(ctx, id, cursor)
}

func (s Instances) PodStats(ctx context.Context, id string) (microvm.PodStats, error) {
	return s.engine.manager.PodStats(ctx, id)
}

func (s Instances) RestartContainer(ctx context.Context, id, container string) error {
	return s.engine.manager.RestartContainer(ctx, id, container)
}

func (s Instances) Usage(ctx context.Context, id string) (microvm.UsageSample, error) {
	return s.engine.manager.Usage(ctx, id)
}

func (s Instances) AbuseSample(ctx context.Context, id string) (microvm.AbuseSample, error) {
	return s.engine.manager.AbuseSample(ctx, id)
}

func (s Instances) ExportImage(ctx context.Context, id string, request microvm.ExportImageRequest) (microvm.ImageInfo, error) {
	return s.engine.manager.ExportImage(ctx, id, request)
}

func (s Instances) BackupVolumes(ctx context.Context, id string, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
	return s.engine.volumes.BackUpAttached(ctx, id, request)
}

func (s Instances) UpdateNetwork(ctx context.Context, id string, settings microvm.NetworkSettings) error {
	return s.engine.manager.UpdateNetwork(ctx, id, settings)
}

func (s Instances) DialPort(ctx context.Context, id string, target microvm.PortTarget) (net.Conn, error) {
	return s.engine.manager.DialPort(ctx, id, target)
}

func (s Instances) ServiceTarget(ctx context.Context, id, service string) (microvm.ProxyTarget, error) {
	return s.engine.manager.ServiceTarget(ctx, id, service)
}
