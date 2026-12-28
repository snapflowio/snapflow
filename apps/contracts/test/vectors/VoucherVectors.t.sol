// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { ECDSA } from "@openzeppelin-contracts/utils/cryptography/ECDSA.sol";
import { EIP712 } from "@openzeppelin-contracts/utils/cryptography/EIP712.sol";
import { MessageHashUtils } from "@openzeppelin-contracts/utils/cryptography/MessageHashUtils.sol";
import { Test } from "forge-std/Test.sol";
import { EscrowHashing } from "../../src/libraries/EscrowHashing.sol";
import { EscrowLimits } from "../../src/libraries/EscrowLimits.sol";
import { LOCK_SLOTS, PayoutsLimits } from "../../src/libraries/PayoutsLimits.sol";
import { Voucher } from "../../src/types/EscrowTypes.sol";
import { HostWithdrawal, PayoutAddress } from "../../src/types/PayoutsTypes.sol";
import { VectorHashing } from "./VectorHashing.sol";
import { VoucherVectorsConfig } from "./VoucherVectorsConfig.sol";

contract VoucherVectors_Test is Test, VoucherVectorsConfig {
    struct Eip712Domain {
        string name;
        string version;
        uint256 chainId;
        address verifyingContract;
    }

    string private constant DOMAIN_TYPE =
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)";
    string private constant VOUCHER_TYPE =
        "Voucher(address customer,bytes32 salt,uint128 cumulativeAmount,uint64 timestamp,bytes32 metadata)";
    string private constant PAYOUT_ADDRESS_TYPE =
        "PayoutAddress(address host,address payout,uint256 nonce,uint256 deadline)";
    string private constant HOST_WITHDRAWAL_TYPE =
        "HostWithdrawal(address host,address relayer,uint256 relayFee,uint256 nonce,uint256 deadline)";
    string private constant PAYOUTS = ".payouts";
    uint256 private constant INVALID_SIGNATURE_COUNT = 4;

    string private json;
    EIP712 private escrow;
    EIP712 private payouts;
    VectorHashing private hashing;

    function setUp() external {
        vm.chainId(VECTOR_CHAIN_ID);
        json = vm.readFile(VECTORS_PATH);
        address escrowAddress = vm.parseJsonAddress(json, ".verifyingContract");
        deployCodeTo("SnapflowEscrow.sol:SnapflowEscrow", vectorEscrowConstructorArgs(), escrowAddress);
        escrow = EIP712(escrowAddress);
        address payoutsAddress = vm.parseJsonAddress(json, string.concat(PAYOUTS, ".verifyingContract"));
        deployCodeTo(
            "SnapflowSupplierPayouts.sol:SnapflowSupplierPayouts", vectorPayoutsConstructorArgs(), payoutsAddress
        );
        payouts = EIP712(payoutsAddress);
        hashing = new VectorHashing();
    }

    function test_EscrowHeader() external view {
        _assertDomainHeader("", escrow);
        assertEq(vm.parseJsonAddress(json, ".depositRouter"), VECTOR_ROUTER);
        assertEq(vm.parseJsonAddress(json, ".signer"), vm.addr(VECTOR_SIGNER_KEY));
        assertEq(vm.parseJsonUint(json, ".signerKey"), VECTOR_SIGNER_KEY);
    }

    function test_PayoutsHeader() external view {
        _assertDomainHeader(PAYOUTS, payouts);
        assertEq(vm.parseJsonAddress(json, ".payouts.host"), vm.addr(VECTOR_HOST_KEY));
        assertEq(vm.parseJsonUint(json, ".payouts.hostKey"), VECTOR_HOST_KEY);
        assertEq(VECTOR_HOST, vm.addr(VECTOR_HOST_KEY));
    }

    function test_TypeHashes() external view {
        assertEq(vm.parseJsonBytes32(json, ".typeHashes.voucher"), vm.eip712HashType(VOUCHER_TYPE));
        assertEq(
            vm.parseJsonBytes32(json, ".typeHashes.depositAuthorizationTag"), EscrowHashing.DEPOSIT_AUTHORIZATION_TAG
        );
        assertEq(vm.parseJsonBytes32(json, ".payouts.typeHashes.payoutAddress"), vm.eip712HashType(PAYOUT_ADDRESS_TYPE));
        assertEq(
            vm.parseJsonBytes32(json, ".payouts.typeHashes.hostWithdrawal"), vm.eip712HashType(HOST_WITHDRAWAL_TYPE)
        );
    }

    function test_EscrowLimits() external view {
        assertEq(vm.parseJsonUint(json, ".limits.minWithdrawalDelay"), EscrowLimits.MIN_WITHDRAWAL_DELAY);
        assertEq(vm.parseJsonUint(json, ".limits.maxWithdrawalDelay"), EscrowLimits.MAX_WITHDRAWAL_DELAY);
        assertEq(vm.parseJsonUint(json, ".limits.minClaimWindow"), EscrowLimits.MIN_CLAIM_WINDOW);
        assertEq(vm.parseJsonUint(json, ".limits.maxClaimWindow"), EscrowLimits.MAX_CLAIM_WINDOW);
        assertEq(vm.parseJsonUint(json, ".limits.maxSignerThawPeriod"), EscrowLimits.MAX_SIGNER_THAW_PERIOD);
        assertEq(vm.parseJsonUint(json, ".limits.maxSignerLifetime"), EscrowLimits.MAX_SIGNER_LIFETIME);
        assertEq(vm.parseJsonUint(json, ".limits.claimLimitWindow"), EscrowLimits.CLAIM_LIMIT_WINDOW);
        assertEq(vm.parseJsonUint(json, ".limits.minClaimLimit"), EscrowLimits.MIN_CLAIM_LIMIT);
        assertEq(vm.parseJsonUint(json, ".limits.signerBurstHours"), EscrowLimits.SIGNER_BURST_HOURS);
        assertEq(vm.parseJsonUint(json, ".limits.maxRelayFee"), EscrowLimits.MAX_RELAY_FEE);
        assertEq(vm.parseJsonUint(json, ".limits.minAutoTopUpInterval"), EscrowLimits.MIN_AUTO_TOP_UP_INTERVAL);
        assertEq(vm.parseJsonUint(json, ".limits.fraudSuspensionPeriod"), EscrowLimits.FRAUD_SUSPENSION_PERIOD);
        assertEq(vm.parseJsonUint(json, ".limits.maxClaimsFreeze"), EscrowLimits.MAX_CLAIMS_FREEZE);
        assertEq(vm.parseJsonUint(json, ".limits.claimsFreezeCooldown"), EscrowLimits.CLAIMS_FREEZE_COOLDOWN);
        assertEq(vm.parseJsonUint(json, ".limits.maxBatchSize"), EscrowLimits.MAX_BATCH_SIZE);
        assertEq(vm.parseJsonUint(json, ".limits.batchItemGas"), EscrowLimits.BATCH_ITEM_GAS);
        assertEq(vm.parseJsonUint(json, ".limits.batchItemGasRequired"), EscrowLimits.BATCH_ITEM_GAS_REQUIRED);
    }

    function test_PayoutsLimits() external view {
        assertEq(vm.parseJsonUint(json, ".payouts.limits.minReleaseDelay"), PayoutsLimits.MIN_RELEASE_DELAY);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.maxReleaseDelay"), PayoutsLimits.MAX_RELEASE_DELAY);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.minPayoutChangeDelay"), PayoutsLimits.MIN_PAYOUT_CHANGE_DELAY);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.maxPayoutChangeDelay"), PayoutsLimits.MAX_PAYOUT_CHANGE_DELAY);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.postingLimitWindow"), PayoutsLimits.POSTING_LIMIT_WINDOW);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.maxPostingsPerCall"), PayoutsLimits.MAX_POSTINGS_PER_CALL);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.lockSlots"), LOCK_SLOTS);
        assertEq(vm.parseJsonUint(json, ".payouts.limits.maxRelayFee"), PayoutsLimits.MAX_RELAY_FEE);
    }

    function test_Vouchers() external view {
        (string[] memory names, Voucher[] memory vouchers) = vectorVouchers();
        for (uint256 i; i < vouchers.length; ++i) {
            Voucher memory voucher = vouchers[i];
            string memory path = _entry(".vouchers", i);
            assertEq(vm.parseJsonString(json, string.concat(path, ".name")), names[i]);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".customer")), voucher.customer);
            assertEq(vm.parseJsonBytes32(json, string.concat(path, ".salt")), voucher.salt);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".cumulativeAmount")), voucher.cumulativeAmount);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".timestamp")), voucher.timestamp);
            assertEq(vm.parseJsonBytes32(json, string.concat(path, ".metadata")), voucher.metadata);
            bytes32 channelId = keccak256(abi.encode(block.chainid, address(escrow), voucher.customer, voucher.salt));
            assertEq(hashing.channelIdOf(voucher, address(escrow)), channelId);
            assertEq(vm.parseJsonBytes32(json, string.concat(path, ".channelId")), channelId);

            bytes32 digest = _typedDigest(escrow, VOUCHER_TYPE, abi.encode(voucher));
            assertEq(_contractDigest(escrow, hashing.voucherStructHash(voucher)), digest);
            _assertSigned(path, digest, VECTOR_SIGNER_KEY);
        }
    }

    function test_SignerProofs() external view {
        (string[] memory names, address[] memory customers, uint256[] memory deadlines) = vectorSignerProofs();
        for (uint256 i; i < customers.length; ++i) {
            string memory path = _entry(".signerProofs", i);
            assertEq(vm.parseJsonString(json, string.concat(path, ".name")), names[i]);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".customer")), customers[i]);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".deadline")), deadlines[i]);
            _assertSigned(
                path, EscrowHashing.signerProofDigest(address(escrow), deadlines[i], customers[i]), VECTOR_SIGNER_KEY
            );
        }
    }

    function test_HostWithdrawals() external view {
        (string[] memory names, HostWithdrawal[] memory withdrawals) = vectorHostWithdrawals();
        for (uint256 i; i < withdrawals.length; ++i) {
            string memory path = _entry(".payouts.hostWithdrawals", i);
            HostWithdrawal memory withdrawal = withdrawals[i];
            assertEq(vm.parseJsonString(json, string.concat(path, ".name")), names[i]);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".host")), withdrawal.host);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".relayer")), withdrawal.relayer);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".relayFee")), withdrawal.relayFee);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".nonce")), withdrawal.nonce);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".deadline")), withdrawal.deadline);
            bytes32 digest = _typedDigest(payouts, HOST_WITHDRAWAL_TYPE, abi.encode(withdrawal));
            assertEq(_contractDigest(payouts, hashing.hostWithdrawalStructHash(withdrawal)), digest);
            _assertSigned(path, digest, VECTOR_HOST_KEY);
        }
    }

    function test_PayoutAddresses() external view {
        (string[] memory names, PayoutAddress[] memory changes) = vectorPayoutAddresses();
        for (uint256 i; i < changes.length; ++i) {
            string memory path = _entry(".payouts.payoutAddresses", i);
            PayoutAddress memory change = changes[i];
            assertEq(vm.parseJsonString(json, string.concat(path, ".name")), names[i]);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".host")), change.host);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".payout")), change.payout);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".nonce")), change.nonce);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".deadline")), change.deadline);
            bytes32 digest = _typedDigest(payouts, PAYOUT_ADDRESS_TYPE, abi.encode(change));
            assertEq(_contractDigest(payouts, hashing.payoutAddressStructHash(change)), digest);
            _assertSigned(path, digest, VECTOR_HOST_KEY);
        }
    }

    function test_DepositNonces() external view {
        (string[] memory names, DepositNonceVector[] memory deposits) = vectorDepositNonces();
        for (uint256 i; i < deposits.length; ++i) {
            string memory path = _entry(".depositNonces", i);
            DepositNonceVector memory deposit = deposits[i];
            assertEq(vm.parseJsonString(json, string.concat(path, ".name")), names[i]);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".payer")), deposit.payer);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".customer")), deposit.customer);
            assertEq(vm.parseJsonAddress(json, string.concat(path, ".relayer")), deposit.relayer);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".amount")), deposit.amount);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".relayFee")), deposit.relayFee);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".validAfter")), deposit.validAfter);
            assertEq(vm.parseJsonUint(json, string.concat(path, ".validBefore")), deposit.validBefore);
            assertEq(vm.parseJsonBytes32(json, string.concat(path, ".salt")), deposit.salt);
            assertEq(vm.parseJsonBytes32(json, string.concat(path, ".nonce")), vectorDepositNonce(deposit));
        }
    }

    function test_InvalidVoucherSignaturesAreRejected() external view {
        (, Voucher[] memory vouchers) = vectorVouchers();
        address signer = vm.addr(VECTOR_SIGNER_KEY);
        assertFalse(vm.keyExistsJson(json, _entry(".invalidVoucherSignatures", INVALID_SIGNATURE_COUNT)));
        for (uint256 i; i < INVALID_SIGNATURE_COUNT; ++i) {
            string memory path = _entry(".invalidVoucherSignatures", i);
            Voucher memory voucher = vouchers[vm.parseJsonUint(json, string.concat(path, ".voucher"))];
            bytes memory signature = vm.parseJsonBytes(json, string.concat(path, ".signature"));
            (address recovered, ECDSA.RecoverError recoverError,) =
                ECDSA.tryRecover(_typedDigest(escrow, VOUCHER_TYPE, abi.encode(voucher)), signature);
            assertTrue(
                recoverError != ECDSA.RecoverError.NoError || recovered != signer,
                vm.parseJsonString(json, string.concat(path, ".name"))
            );
        }
    }

    function _assertDomainHeader(string memory section, EIP712 domain) private view {
        (, string memory name, string memory version,,,,) = domain.eip712Domain();
        assertEq(vm.parseJsonUint(json, string.concat(section, ".chainId")), VECTOR_CHAIN_ID);
        assertEq(vm.parseJsonString(json, string.concat(section, ".domainName")), name);
        assertEq(vm.parseJsonString(json, string.concat(section, ".domainVersion")), version);
    }

    function _typedDigest(
        EIP712 domain,
        string memory structType,
        bytes memory encodedStruct
    )
        private
        view
        returns (bytes32)
    {
        return _contractDigest(domain, vm.eip712HashStruct(structType, encodedStruct));
    }

    function _contractDigest(EIP712 domain, bytes32 structHash) private view returns (bytes32) {
        (, string memory name, string memory version, uint256 chainId, address verifyingContract,,) =
            domain.eip712Domain();
        bytes32 domainSeparator =
            vm.eip712HashStruct(DOMAIN_TYPE, abi.encode(Eip712Domain(name, version, chainId, verifyingContract)));
        return MessageHashUtils.toTypedDataHash(domainSeparator, structHash);
    }

    function _assertSigned(string memory path, bytes32 digest, uint256 key) private view {
        assertEq(vm.parseJsonBytes32(json, string.concat(path, ".digest")), digest);
        bytes memory signature = vm.parseJsonBytes(json, string.concat(path, ".signature"));
        assertEq(ECDSA.recover(digest, signature), vm.addr(key));
    }

    function _entry(string memory array, uint256 index) private pure returns (string memory) {
        return string.concat(array, "[", vm.toString(index), "]");
    }
}
