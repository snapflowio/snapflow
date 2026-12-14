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

package templates

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/images"
)

const (
	SeedGeneration     = 1
	seedSpecification  = 0
	intentDigestPrefix = "sha256:"
	seedDiscardTimeout = 30 * time.Second
)

func (c *Cache) buildSeed(ctx context.Context, request microvm.CreateRequest) (returnErr error) {
	buildContext, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	c.admission.BeginPreemptible(request.ID, func() { cancel(errSeedPreempted) })
	defer c.admission.EndPreemptible(request.ID)
	defer func() {
		if returnErr != nil {
			returnErr = errors.Join(returnErr, c.discardSeed(ctx, request.ID))
		}
	}()
	err := c.seeds.BootSeed(buildContext, request)
	cause := seedDeferral(buildContext, err)
	if cause == nil {
		return err
	}
	c.logger.InfoContext(ctx, "runtime template seed gave way to workloads", "instance_id", request.ID, "reason", cause)
	return fmt.Errorf("%w: %w", errDeferred, cause)
}

func seedDeferral(buildContext context.Context, err error) error {
	if err == nil {
		return nil
	}
	if cause := context.Cause(buildContext); errors.Is(cause, errSeedPreempted) || errors.Is(cause, context.Canceled) {
		return cause
	}
	if admission.IsInsufficient(err) {
		return err
	}
	return nil
}

func (c *Cache) discardSeed(ctx context.Context, seedID string) error {
	discardContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), seedDiscardTimeout)
	defer cancel()
	if err := c.instances.Destroy(discardContext, seedID); err != nil {
		return fmt.Errorf("discard unfinished template seed: %w", err)
	}
	return nil
}

func (c *Cache) destroySeed(ctx context.Context, seedID string) error {
	if keyID, pooled := c.pool.keyForSeed(seedID); pooled {
		c.pool.Discard(ctx, keyID)
	}
	return c.instances.Destroy(ctx, seedID)
}

func SeedRequest(keyID string, imageRecord images.Record, request microvm.CreateRequest) microvm.CreateRequest {
	seedID := seedIDFor(keyID)
	seedRequest := request
	seedRequest.ID = seedID
	seedRequest.Identity = seedIdentity(seedID, keyID)
	seedRequest.Image = imageRecord.DigestReference()
	seedRequest.ImagePullPolicy = microvm.PullNever
	seedRequest.Env = nil
	seedRequest.SecretEnv = nil
	seedRequest.Entrypoint = nil
	seedRequest.Registry = nil
	seedRequest.RestartPolicy = nil
	seedRequest.Workload = nil
	seedRequest.NetworkBlockAll = nil
	seedRequest.NetworkAllowList = nil
	seedRequest.UserID = ""
	seedRequest.OSUser = ""
	seedRequest.Labels = nil
	return seedRequest
}

func seedIdentity(seedID, keyID string) microvm.ArtifactIdentity {
	return microvm.ArtifactIdentity{
		InstanceID:              seedID,
		AssignmentGeneration:    SeedGeneration,
		LifecycleGeneration:     SeedGeneration,
		SpecificationGeneration: seedSpecification,
		IntentDigest:            intentDigestPrefix + keyID,
	}
}
