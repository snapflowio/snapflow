// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/canary"
	"github.com/snapflowio/snapflow/internal/workloads/reconcile"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/trace"
)

const (
	traceParentHeader       = "traceparent"
	traceStateHeader        = "tracestate"
	tracerName              = "github.com/snapflowio/snapflow/jobs"
	jobSpanPrefix           = "job."
	jobStatusSchema         = "UpdateJobStatus"
	jobErrorMessageProperty = "errorMessage"
)

type ExecutorConfig struct {
	RuntimeIdentity        string
	ReleaseIdentity        string
	QualificationDirectory string
}

type ExecutorDependencies struct {
	Client           *control.Client
	Runtime          Runtime
	Outbox           *Outbox
	LocalRuntimes    *reconcile.LocalRuntimes
	Converger        canary.Converger
	Snapshots        Snapshots
	BuildLogs        BuildLogs
	Meter            BuildMeter
	Session          control.SessionCredentials
	Identity         *state.Identity
	MachineInventory func(context.Context) (*apiclient.HostInventory, error)
	ProveIsolation   func(context.Context) (blockedBy string, err error)
}

type Executor struct {
	log                    *slog.Logger
	client                 *control.Client
	runtime                Runtime
	outbox                 *Outbox
	localRuntimes          *reconcile.LocalRuntimes
	converger              canary.Converger
	snapshots              Snapshots
	buildLogs              BuildLogs
	meter                  BuildMeter
	session                control.SessionCredentials
	runtimeIdentity        string
	releaseIdentity        string
	identity               *state.Identity
	qualificationDirectory string
	machineInventory       func(context.Context) (*apiclient.HostInventory, error)
	proveIsolation         func(context.Context) (blockedBy string, err error)
	inFlightMu             sync.Mutex
	inFlight               map[string]*execution
	errorMessageLimit      int
	commandSlots           *commandSlots
}

func NewExecutor(cfg ExecutorConfig, deps ExecutorDependencies) (*Executor, error) {
	if err := deps.Session.Validate(); err != nil {
		return nil, err
	}
	if strings.TrimSpace(cfg.RuntimeIdentity) == "" || strings.TrimSpace(cfg.ReleaseIdentity) == "" {
		return nil, errors.New("the Snapflow runtime and release identities are required")
	}
	errorMessageLimit, err := apivalidation.MaximumLength(jobStatusSchema, jobErrorMessageProperty)
	if err != nil {
		return nil, err
	}
	if !filepath.IsAbs(cfg.QualificationDirectory) {
		return nil, errors.New("the machine qualification work directory must be absolute")
	}
	if err := os.RemoveAll(cfg.QualificationDirectory); err != nil {
		return nil, fmt.Errorf("clear interrupted machine qualification samples: %w", err)
	}
	return &Executor{
		log:                    slog.Default().With(slog.String("component", "executor")),
		client:                 deps.Client,
		runtime:                deps.Runtime,
		outbox:                 deps.Outbox,
		localRuntimes:          deps.LocalRuntimes,
		converger:              deps.Converger,
		snapshots:              deps.Snapshots,
		buildLogs:              deps.BuildLogs,
		meter:                  deps.Meter,
		session:                deps.Session,
		runtimeIdentity:        strings.TrimSpace(cfg.RuntimeIdentity),
		releaseIdentity:        strings.TrimSpace(cfg.ReleaseIdentity),
		identity:               deps.Identity,
		qualificationDirectory: cfg.QualificationDirectory,
		machineInventory:       deps.MachineInventory,
		proveIsolation:         deps.ProveIsolation,
		inFlight:               make(map[string]*execution),
		errorMessageLimit:      errorMessageLimit,
		commandSlots:           newCommandSlots(),
	}, nil
}

func (e *Executor) Execute(ctx context.Context, job *apiclient.Job, rawPayload json.RawMessage) {
	executionContext, claimed, admitted := e.admit(ctx, job)
	if !admitted {
		return
	}
	defer e.release(job.Id, claimed)

	executionContext = e.extractTraceContext(executionContext, job)
	executionContext, span := otel.Tracer(tracerName).Start(
		executionContext,
		jobSpanPrefix+strings.ToLower(string(job.Type)),
		trace.WithAttributes(jobAttributes(job)...),
	)
	defer span.End()
	jobLog := e.jobLogger(executionContext, job)
	jobLog.InfoContext(executionContext, "Executing job")

	startedAt := time.Now()
	result, err := e.executeWithLeaseRenewal(executionContext, claimed, assignedJob{Job: job, rawPayload: rawPayload})
	if abandoned := abandonedAttempt(ctx, err); abandoned != "" {
		e.outbox.Release(job)
		jobLog.WarnContext(executionContext, "Job attempt abandoned; leaving it to the control plane", "reason", abandoned, "error", err)
		span.RecordError(err)
		span.SetStatus(codes.Error, abandoned)
		return
	}
	e.submit(context.WithoutCancel(executionContext), job, jobLog, span, result, err, time.Since(startedAt))
}

func abandonedAttempt(ctx context.Context, err error) string {
	switch {
	case err == nil:
		return ""
	case ctx.Err() != nil:
		return "job interrupted by Snapflow shutdown"
	case errors.Is(err, errLeaseLost):
		return "job lease was lost"
	default:
		return ""
	}
}

func (e *Executor) submit(
	ctx context.Context,
	job *apiclient.Job,
	jobLog *slog.Logger,
	span trace.Span,
	result *apiclient.JobResult,
	err error,
	duration time.Duration,
) {
	switch {
	case err == nil:
		jobLog.InfoContext(ctx, "Job completed successfully")
	case workload.IsTenantInput(err):
		jobLog.WarnContext(ctx, "Job refused the tenant input", "error", err)
	case workload.IsCommandFailure(err):
		jobLog.WarnContext(ctx, "Job command failed in the guest")
	default:
		jobLog.ErrorContext(ctx, "Job failed", "error", err)
	}
	if err != nil {
		if !workload.IsCommandFailure(err) {
			span.RecordError(err)
		}
		span.SetStatus(codes.Error, "job execution failed")
	}
	if submitErr := e.outbox.Submit(ctx, e.jobResult(job, result, err, duration)); submitErr != nil {
		jobLog.ErrorContext(ctx, "Failed to record job result", "error", submitErr)
	}
}

func jobAttributes(job *apiclient.Job) []attribute.KeyValue {
	attributes := []attribute.KeyValue{
		attribute.String("job.id", job.Id),
		attribute.String("job.type", string(job.Type)),
		attribute.String("job.status", string(job.Status)),
	}
	if resourceID := job.ResourceId; resourceID != "" {
		attributes = append(attributes, attribute.String("resource.id", resourceID))
	}
	if resourceType := job.ResourceType; resourceType != "" {
		attributes = append(attributes, attribute.String("resource.type", string(resourceType)))
	}
	return attributes
}

func (e *Executor) jobLogger(ctx context.Context, job *apiclient.Job) *slog.Logger {
	jobLog := e.log.With(
		slog.String("job_id", job.Id),
		slog.String("job_type", string(job.Type)),
	)
	if resourceType := job.ResourceType; resourceType != "" {
		jobLog = jobLog.With(slog.String("resource_type", string(resourceType)))
	}
	if resourceID := job.ResourceId; resourceID != "" {
		jobLog = jobLog.With(slog.String("resource_id", resourceID))
	}
	if spanContext := trace.SpanContextFromContext(ctx); spanContext.IsValid() {
		jobLog = jobLog.With(
			slog.String("trace_id", spanContext.TraceID().String()),
			slog.String("span_id", spanContext.SpanID().String()),
		)
	}
	return jobLog
}

func (e *Executor) extractTraceContext(ctx context.Context, job *apiclient.Job) context.Context {
	if job.TraceContext == nil || len(*job.TraceContext) == 0 {
		return ctx
	}
	carrier := propagation.MapCarrier{}
	for key, value := range *job.TraceContext {
		normalizedKey := strings.ToLower(key)
		switch normalizedKey {
		case traceParentHeader, traceStateHeader:
			carrier[normalizedKey] = value
		}
	}
	extracted := otel.GetTextMapPropagator().Extract(ctx, carrier)
	spanContext := trace.SpanContextFromContext(extracted)
	if !spanContext.IsValid() {
		e.log.WarnContext(
			ctx,
			"Job trace context is invalid",
			slog.String("job_id", job.Id),
		)
		return ctx
	}
	e.log.DebugContext(
		extracted,
		"Extracted job trace context",
		slog.String("job_id", job.Id),
		slog.String("trace_id", spanContext.TraceID().String()),
		slog.Bool("sampled", spanContext.IsSampled()),
	)
	return extracted
}
