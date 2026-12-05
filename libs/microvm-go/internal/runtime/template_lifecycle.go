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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"net/http"
	"time"

	"github.com/snapflowio/microvm-go/imagecache"
	"github.com/snapflowio/microvm-go/internal/admission"
	mvmerrors "github.com/snapflowio/microvm-go/internal/errors"
	"github.com/snapflowio/microvm-go/internal/forkvm"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/internal/template"
	"github.com/snapflowio/microvm-go/restartpolicy"
	"github.com/snapflowio/microvm-go/types"
)

const (
	templateSeedGeneration     = 1
	templateSeedSpecification  = 0
	templateIntentDigestPrefix = "sha256:"
	imageDigestSeparator       = "@"
	templateSeedDiscardTimeout = 30 * time.Second
)

var (
	errSeedPreempted  = errors.New("a workload needed the capacity held by the template seed")
	errMachineBusy    = errors.New("the machine is admitting workloads")
	errNoSeedCapacity = errors.New("the machine lacks free capacity for the seed")
)

type templateUnavailableError struct {
	cause error
}

func (e *templateUnavailableError) Error() string { return e.cause.Error() }

func (e *templateUnavailableError) Unwrap() error { return e.cause }

func templateUnavailable(cause error) error {
	if cause == nil {
		return nil
	}
	return &templateUnavailableError{cause: cause}
}

type templateNotPreparedError struct {
	keyID       string
	key         template.Key
	seedRequest types.CreateRequest
}

func (e *templateNotPreparedError) Error() string { return template.ErrNotPrepared.Error() }

func (e *templateNotPreparedError) Unwrap() error { return template.ErrNotPrepared }

func (b *Backend) prepareTemplateAfter(ctx context.Context, templateErr error) {
	var notPrepared *templateNotPreparedError
	if errors.As(templateErr, &notPrepared) {
		b.templates.PrepareDemanded(ctx, notPrepared.keyID, notPrepared.key, notPrepared.seedRequest)
	}
}

func (b *Backend) seedReady(ctx context.Context, candidate template.SeedCandidate) error {
	if !b.admission.Idle() {
		return errMachineBusy
	}
	resources := seedResources(b.createResources(candidate.Request), candidate.Request)
	if candidate.Demanded {
		b.reclaimTemplateDisk(ctx, resources.DiskGiB, candidate.KeyID)
	}
	if !b.admission.Fits(resources) {
		return errNoSeedCapacity
	}
	return nil
}

func seedResources(create admission.Resources, request types.CreateRequest) admission.Resources {
	create.DiskGiB += request.MemoryQuota
	return create
}

func (b *Backend) scheduleTemplateSeeds(ctx context.Context) {
	for {
		released := b.admission.Released()
		b.templates.BuildQueued(ctx, b.seedReady)
		select {
		case <-ctx.Done():
			return
		case <-released:
		case <-b.templates.Queued():
		}
	}
}

type templateSeeds struct {
	backend *Backend
}

func (seeds templateSeeds) BuildSeed(ctx context.Context, request types.CreateRequest) (returnErr error) {
	buildContext, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	seeds.backend.admission.BeginPreemptible(request.ID, func() { cancel(errSeedPreempted) })
	defer seeds.backend.admission.EndPreemptible(request.ID)
	defer func() {
		if returnErr != nil {
			returnErr = errors.Join(returnErr, seeds.discard(ctx, request.ID))
		}
	}()
	err := seeds.bootSeed(buildContext, request)
	cause := seedDeferral(buildContext, err)
	if cause == nil {
		return err
	}
	slog.InfoContext(ctx, "runtime template seed gave way to workloads", "instance_id", request.ID, "reason", cause)
	return fmt.Errorf("%w: %w", template.ErrDeferred, cause)
}

func (seeds templateSeeds) bootSeed(ctx context.Context, request types.CreateRequest) error {
	if _, err := seeds.backend.createColdWithOptions(ctx, request, createOptions{templateSeed: true}); err != nil {
		return fmt.Errorf("boot runtime template seed: %w", err)
	}
	if err := seeds.backend.Standby(ctx, request.ID); err != nil {
		return fmt.Errorf("snapshot runtime template seed: %w", err)
	}
	return nil
}

func seedDeferral(buildContext context.Context, err error) error {
	if err == nil {
		return nil
	}
	if cause := context.Cause(buildContext); errors.Is(cause, errSeedPreempted) || errors.Is(cause, context.Canceled) {
		return cause
	}
	var insufficient *admission.InsufficientError
	if errors.As(err, &insufficient) {
		return insufficient
	}
	return nil
}

func (seeds templateSeeds) discard(ctx context.Context, seedID string) error {
	discardContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), templateSeedDiscardTimeout)
	defer cancel()
	return resourcecleanup.Wrap("discard unfinished template seed", seeds.backend.Destroy(discardContext, seedID))
}

func (seeds templateSeeds) DestroySeed(ctx context.Context, seedID string) error {
	if keyID, pooled := seeds.backend.templatePool.keyForSeed(seedID); pooled {
		seeds.backend.discardTemplatePool(ctx, keyID)
	}
	return seeds.backend.Destroy(ctx, seedID)
}

func (seeds templateSeeds) CurrentKey(ctx context.Context, stored template.Key, request types.CreateRequest) (template.Key, error) {
	return seeds.backend.currentTemplateKey(ctx, stored, request)
}

func (b *Backend) PrepareTemplate(ctx context.Context, request types.CreateRequest) (string, error) {
	if !b.templateEligible(request) {
		return "", errors.New("runtime request is not eligible for template preparation")
	}
	key, imageRecord, err := b.resolveTemplateKey(ctx, request)
	if err != nil {
		return "", fmt.Errorf("resolve runtime template key: %w", err)
	}
	keyID, err := template.KeyID(key)
	if err != nil {
		return "", err
	}
	b.templates.Prepare(ctx, keyID, key, templateSeedRequest(keyID, imageRecord, request))
	return keyID, nil
}

func (b *Backend) RetainTemplates(keyIDs []string) {
	b.templates.Retain(keyIDs)
}

func (b *Backend) collectTemplates(ctx context.Context) {
	interval := time.NewTicker(b.templates.CollectionInterval())
	defer interval.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-interval.C:
		case <-b.templates.Collections():
		}
		if err := b.templates.Collect(ctx); err != nil && ctx.Err() == nil {
			slog.WarnContext(ctx, "could not fully collect runtime templates", "error", err)
		}
		if err := b.releaseOrphanedImages(ctx); err != nil && ctx.Err() == nil {
			slog.WarnContext(ctx, "could not release orphaned images", "error", err)
		}
	}
}

func (b *Backend) PreparedTemplateKeys(ctx context.Context) ([]string, error) {
	return b.templates.PreparedKeys(ctx)
}

func templateSeedRequest(keyID string, imageRecord imagecache.ImageRecord, request types.CreateRequest) types.CreateRequest {
	seedID := template.SeedID(keyID)
	seedRequest := request
	seedRequest.ID = seedID
	seedRequest.Identity = templateSeedIdentity(seedID, keyID)
	seedRequest.Image = imageRecord.Repository + imageDigestSeparator + imageRecord.Digest
	seedRequest.ImagePullPolicy = types.ImagePullNever
	seedRequest.Env = nil
	seedRequest.SecretEnv = nil
	seedRequest.Entrypoint = nil
	seedRequest.Registry = nil
	seedRequest.RestartPolicy = nil
	seedRequest.NetworkBlockAll = nil
	seedRequest.NetworkAllowList = nil
	seedRequest.UserID = ""
	seedRequest.OSUser = ""
	seedRequest.Labels = nil
	return seedRequest
}

func templateSeedIdentity(seedID, keyID string) types.RuntimeArtifactIdentity {
	return types.RuntimeArtifactIdentity{
		InstanceID:              seedID,
		AssignmentGeneration:    templateSeedGeneration,
		LifecycleGeneration:     templateSeedGeneration,
		SpecificationGeneration: templateSeedSpecification,
		IntentDigest:            templateIntentDigestPrefix + keyID,
	}
}

type templateTimings struct {
	startedAt          time.Time
	keyResolvedAt      time.Time
	seedReadyAt        time.Time
	forkReadyAt        time.Time
	targetConfiguredAt time.Time
}

func (b *Backend) createFromTemplate(ctx context.Context, request types.CreateRequest, diskGiB int64) (string, error) {
	timings := templateTimings{startedAt: time.Now()}
	key, imageRecord, err := b.resolveTemplateKey(ctx, request)
	if err != nil {
		return "", templateUnavailable(err)
	}
	timings.keyResolvedAt = time.Now()
	keyID, err := template.KeyID(key)
	if err != nil {
		return "", err
	}
	b.templatePool.demand(keyID, key)
	seedID, err := b.templates.PreparedSeed(ctx, keyID, key)
	if errors.Is(err, template.ErrNotPrepared) {
		b.reclaimTemplateDisk(ctx, diskGiB, keyID)
		return "", templateUnavailable(&templateNotPreparedError{
			keyID: keyID, key: key, seedRequest: templateSeedRequest(keyID, imageRecord, request),
		})
	}
	if err != nil {
		return "", templateUnavailable(err)
	}
	timings.seedReadyAt = time.Now()
	source, err := b.restoreTemplateTarget(ctx, keyID, key, seedID, request, diskGiB, &timings)
	if err != nil {
		return "", err
	}
	slog.InfoContext(
		ctx,
		"microVM instance restored from template",
		"instance_id", request.ID,
		"template_key", keyID,
		"template_source", source,
		"total_ms", time.Since(timings.startedAt).Milliseconds(),
		"key_ms", timings.keyResolvedAt.Sub(timings.startedAt).Milliseconds(),
		"seed_ms", timings.seedReadyAt.Sub(timings.keyResolvedAt).Milliseconds(),
		"fork_ms", timings.forkReadyAt.Sub(timings.seedReadyAt).Milliseconds(),
		"configure_ms", timings.targetConfiguredAt.Sub(timings.forkReadyAt).Milliseconds(),
		"restore_init_ms", time.Since(timings.targetConfiguredAt).Milliseconds(),
	)
	return request.ID, nil
}

func (b *Backend) restoreTemplateTarget(
	ctx context.Context,
	keyID string,
	key template.Key,
	seedID string,
	request types.CreateRequest,
	diskGiB int64,
	timings *templateTimings,
) (templateSource, error) {
	claimed, err := b.claimPooledTemplate(ctx, keyID, request, timings)
	if err != nil || claimed {
		return templateSourcePool, err
	}
	b.reclaimTemplateDisk(ctx, diskGiB, keyID)
	target := types.ForkRequest{ID: request.ID, AssignmentGeneration: request.Identity.AssignmentGeneration}
	if err := b.forkTemplate(ctx, keyID, key, seedID, target, forkOptions{}); err != nil {
		return templateSourceFork, err
	}
	timings.forkReadyAt = time.Now()
	if err := b.startTemplateTarget(ctx, keyID, request, timings); err != nil {
		return templateSourceFork, err
	}
	b.templatePool.signal()
	return templateSourceFork, nil
}

func (b *Backend) forkTemplate(
	ctx context.Context,
	keyID string,
	key template.Key,
	seedID string,
	target types.ForkRequest,
	options forkOptions,
) error {
	release, err := b.templates.Pin(keyID, key)
	if err != nil {
		return templateUnavailable(fmt.Errorf("validate pinned runtime template: %w", err))
	}
	defer release()
	options.shareSnapshotMemory = true
	_, err = b.forkWithOptions(ctx, seedID, target, options)
	if err == nil {
		return nil
	}
	if errors.Is(err, forkvm.ErrHardlinkUnsupported) {
		b.templates.MarkCloneUnavailable()
	}
	return templateUnavailable(fmt.Errorf("fork runtime template: %w", err))
}

func (b *Backend) startTemplateTarget(ctx context.Context, keyID string, request types.CreateRequest, timings *templateTimings) error {
	metadata, err := b.configureTemplateTarget(ctx, keyID, request)
	if err != nil {
		cleanupErr := b.cleanupTemplateTarget(ctx, request.ID)
		failure := errors.Join(err, cleanupErr)
		if cleanupErr != nil {
			return failure
		}
		return templateUnavailable(failure)
	}
	timings.targetConfiguredAt = time.Now()
	startErr := b.Start(ctx, request.ID, types.StartOptions{Initialization: templateWorkloadInitialization(metadata, request)})
	if startErr == nil {
		return nil
	}
	cleanupErr := b.cleanupTemplateTarget(ctx, request.ID)
	failure := errors.Join(fmt.Errorf("start runtime from template: %w", startErr), cleanupErr)
	var unavailable *templateUnavailableError
	if errors.As(startErr, &unavailable) {
		b.templates.Invalidate(keyID)
		b.discardTemplatePool(ctx, keyID)
	}
	if cleanupErr != nil {
		slog.ErrorContext(ctx, "could not fully clean up failed template target", "instance_id", request.ID, "error", failure)
	}
	return failure
}

func (b *Backend) cleanupTemplateTarget(ctx context.Context, instanceID string) error {
	return resourcecleanup.Wrap("clean up failed template target", b.Destroy(context.WithoutCancel(ctx), instanceID))
}

func (b *Backend) configureTemplateTarget(ctx context.Context, keyID string, request types.CreateRequest) (state.InstanceMetadata, error) {
	guard, err := b.lifecycle.Lock(ctx, request.ID)
	if err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("lock template target: %w", err)
	}
	defer guard.Release()
	metadata, err := b.readInstance(request.ID)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	if err := applyTemplateTargetRequest(&metadata, keyID, request); err != nil {
		return state.InstanceMetadata{}, err
	}
	if err := b.writeInstance(metadata); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("persist template target configuration: %w", err)
	}
	if instanceHasNetwork(metadata) {
		if err := b.applyInstanceEgressPolicy(ctx, metadata); err != nil {
			return state.InstanceMetadata{}, err
		}
	}
	return metadata, nil
}

func applyTemplateTargetRequest(metadata *state.InstanceMetadata, keyID string, request types.CreateRequest) error {
	if err := restartpolicy.Validate(request.RestartPolicy); err != nil {
		return mvmerrors.New(http.StatusBadRequest, err.Error(), invalidRestartPolicyCode)
	}
	metadata.UserID = request.UserID
	metadata.Identity = request.Identity
	metadata.Image = request.Image
	metadata.OSUser = request.OSUser
	metadata.Env = maps.Clone(request.Env)
	metadata.RequiresSecretEnv = len(request.SecretEnv) > 0
	metadata.Labels = maps.Clone(request.Labels)
	metadata.Entrypoint = append([]string(nil), request.Entrypoint...)
	metadata.RestartPolicy = request.RestartPolicy
	metadata.RawRequest = types.PersistentCreateRequest(request)
	metadata.TemplateSeed = false
	metadata.TemplatePool = ""
	metadata.TemplateKey = keyID
	metadata.WorkloadInitialized = false
	if _, err := instanceEgressPolicy(*metadata); err != nil {
		return mvmerrors.NewInvalidRequest(err)
	}
	return nil
}

func templateWorkloadInitialization(metadata state.InstanceMetadata, request types.CreateRequest) *types.WorkloadInitialization {
	return &types.WorkloadInitialization{
		InstanceID:   metadata.ID,
		GenerationID: metadata.GenerationID,
		OSUser:       request.OSUser,
		Env:          maps.Clone(request.Env),
		SecretEnv:    maps.Clone(request.SecretEnv),
		Entrypoint:   append([]string(nil), request.Entrypoint...),
	}
}
