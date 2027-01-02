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

package builder

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"fmt"
	"math/big"
	"net"
	"time"
)

const (
	builderCertificateName     = "snapflow-builder"
	builderCertificateLifetime = 365 * 24 * time.Hour
	builderCertificateBackdate = time.Hour
	builderSerialBits          = 127
	certificateBlock           = "CERTIFICATE"
	privateKeyBlock            = "PRIVATE KEY"
	http2Protocol              = "h2"
)

type builderIdentity struct {
	bundle []byte
	client *tls.Config
}

func newBuilderIdentity() (builderIdentity, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return builderIdentity{}, fmt.Errorf("generate the builder key: %w", err)
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), builderSerialBits))
	if err != nil {
		return builderIdentity{}, fmt.Errorf("generate the builder certificate serial: %w", err)
	}
	now := time.Now()
	template := &x509.Certificate{
		SerialNumber:          serial,
		Subject:               pkix.Name{CommonName: builderCertificateName},
		DNSNames:              []string{builderCertificateName},
		NotBefore:             now.Add(-builderCertificateBackdate),
		NotAfter:              now.Add(builderCertificateLifetime),
		KeyUsage:              x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth, x509.ExtKeyUsageClientAuth},
		BasicConstraintsValid: true,
		IsCA:                  true,
	}
	certificate, err := x509.CreateCertificate(rand.Reader, template, template, key.Public(), key)
	if err != nil {
		return builderIdentity{}, fmt.Errorf("create the builder certificate: %w", err)
	}
	encodedKey, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return builderIdentity{}, fmt.Errorf("encode the builder key: %w", err)
	}
	var bundle bytes.Buffer
	if err := errors.Join(
		pem.Encode(&bundle, &pem.Block{Type: certificateBlock, Bytes: certificate}),
		pem.Encode(&bundle, &pem.Block{Type: privateKeyBlock, Bytes: encodedKey}),
	); err != nil {
		return builderIdentity{}, fmt.Errorf("encode the builder identity: %w", err)
	}
	pair, err := tls.X509KeyPair(bundle.Bytes(), bundle.Bytes())
	if err != nil {
		return builderIdentity{}, fmt.Errorf("load the builder identity: %w", err)
	}
	trusted := x509.NewCertPool()
	trusted.AppendCertsFromPEM(bundle.Bytes())
	return builderIdentity{
		bundle: bundle.Bytes(),
		client: &tls.Config{
			MinVersion:   tls.VersionTLS13,
			Certificates: []tls.Certificate{pair},
			RootCAs:      trusted,
			ServerName:   builderCertificateName,
			NextProtos:   []string{http2Protocol},
		},
	}, nil
}

func (identity builderIdentity) secure(ctx context.Context, connection net.Conn) (net.Conn, error) {
	secured := tls.Client(connection, identity.client)
	if err := secured.HandshakeContext(ctx); err != nil {
		return nil, errors.Join(fmt.Errorf("authenticate the organization builder: %w", err), connection.Close())
	}
	return secured, nil
}
