// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package requestmetrics

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	interval                = time.Minute
	reportEvery             = 10 * time.Second
	requestTimeout          = 10 * time.Second
	maximumSamples          = 50_000
	maximumSamplesPerReport = 1_000
	latencyLimitCount       = 11
)

func latencyLimits() [latencyLimitCount]time.Duration {
	return [...]time.Duration{
		5 * time.Millisecond,
		10 * time.Millisecond,
		25 * time.Millisecond,
		50 * time.Millisecond,
		100 * time.Millisecond,
		250 * time.Millisecond,
		500 * time.Millisecond,
		time.Second,
		2500 * time.Millisecond,
		5 * time.Second,
		10 * time.Second,
	}
}

type API interface {
	ReportRequestMetrics(ctx context.Context, report apiclient.RequestMetricsReport) error
}

type sampleKey struct {
	serviceID uuid.UUID
	startedAt time.Time
}

type Recorder struct {
	api        API
	logger     *slog.Logger
	reporterID uuid.UUID
	mu         sync.Mutex
	samples    map[sampleKey]*apiclient.RequestMetricSample
	dropped    int
}

func New(api API) (*Recorder, error) {
	if api == nil {
		return nil, errors.New("request metrics require a control API")
	}
	return &Recorder{
		api:        api,
		logger:     slog.Default(),
		reporterID: uuid.New(),
		samples:    make(map[sampleKey]*apiclient.RequestMetricSample),
	}, nil
}

func (recorder *Recorder) RecordResponse(serviceID uuid.UUID, statusCode int) {
	recorder.record(serviceID, func(sample *apiclient.RequestMetricSample) {
		countStatus(sample, statusCode)
	})
}

func (recorder *Recorder) RecordServed(serviceID uuid.UUID, statusCode int, latency time.Duration) {
	recorder.record(serviceID, func(sample *apiclient.RequestMetricSample) {
		countStatus(sample, statusCode)
		sample.LatencyCounts[latencyBucket(latency)]++
	})
}

func (recorder *Recorder) record(serviceID uuid.UUID, count func(*apiclient.RequestMetricSample)) {
	recorder.mu.Lock()
	defer recorder.mu.Unlock()
	key := sampleKey{serviceID: serviceID, startedAt: time.Now().UTC().Truncate(interval)}
	sample, exists := recorder.samples[key]
	if !exists {
		if len(recorder.samples) >= maximumSamples {
			recorder.dropped++
			return
		}
		sample = &apiclient.RequestMetricSample{
			ServiceId:     key.serviceID,
			StartedAt:     key.startedAt,
			LatencyCounts: make([]int32, latencyLimitCount+1),
		}
		recorder.samples[key] = sample
	}
	count(sample)
}

func countStatus(sample *apiclient.RequestMetricSample, statusCode int) {
	switch {
	case statusCode >= http.StatusInternalServerError:
		sample.ServerErrors++
	case statusCode >= http.StatusBadRequest:
		sample.ClientErrors++
	case statusCode >= http.StatusMultipleChoices:
		sample.Redirects++
	default:
		sample.Successes++
	}
}

func latencyBucket(latency time.Duration) int {
	for index, limit := range latencyLimits() {
		if latency <= limit {
			return index
		}
	}
	return latencyLimitCount
}

func (recorder *Recorder) Run(ctx context.Context) error {
	reportContext := context.WithoutCancel(ctx)
	ticker := time.NewTicker(reportEvery)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			recorder.report(reportContext, time.Now().Add(interval))
			return nil
		case now := <-ticker.C:
			recorder.report(reportContext, now)
		}
	}
}

func (recorder *Recorder) report(ctx context.Context, now time.Time) {
	for {
		samples := recorder.completed(now)
		if len(samples) == 0 {
			return
		}
		requestContext, cancel := context.WithTimeout(ctx, requestTimeout)
		err := recorder.api.ReportRequestMetrics(requestContext, apiclient.RequestMetricsReport{
			ReporterId: recorder.reporterID,
			Samples:    samples,
		})
		cancel()
		if control.IsRetryable(err) {
			recorder.logger.Debug("could not report request metrics", "samples", len(samples), "error", err)
			return
		}
		if err != nil {
			recorder.logger.Warn("control API rejected request metrics", "samples", len(samples), "error", err)
		}
		recorder.forget(samples)
	}
}

func (recorder *Recorder) completed(now time.Time) []apiclient.RequestMetricSample {
	recorder.mu.Lock()
	defer recorder.mu.Unlock()
	var samples []apiclient.RequestMetricSample
	for key, sample := range recorder.samples {
		if len(samples) == maximumSamplesPerReport {
			break
		}
		if !key.startedAt.Add(interval).After(now) {
			samples = append(samples, *sample)
		}
	}
	return samples
}

func (recorder *Recorder) forget(samples []apiclient.RequestMetricSample) {
	recorder.mu.Lock()
	defer recorder.mu.Unlock()
	for _, sample := range samples {
		delete(recorder.samples, sampleKey{serviceID: sample.ServiceId, startedAt: sample.StartedAt})
	}
	if recorder.dropped > 0 {
		recorder.logger.Warn("dropped request metrics while the control API was unavailable", "responses", recorder.dropped)
		recorder.dropped = 0
	}
}
