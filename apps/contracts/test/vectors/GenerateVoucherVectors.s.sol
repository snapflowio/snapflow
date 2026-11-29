// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0
pragma solidity 0.8.38;

import { MessageHashUtils } from "@openzeppelin-contracts/utils/cryptography/MessageHashUtils.sol";
import { Script } from "forge-std/Script.sol";
import { SnapflowEscrow } from "../../src/SnapflowEscrow.sol";
import { EscrowHashing } from "../../src/libraries/EscrowHashing.sol";
import { EscrowLimits } from "../../src/libraries/EscrowLimits.sol";
import { HostWithdrawal, Voucher } from "../../src/types/EscrowTypes.sol";
import { VectorHashing } from "./VectorHashing.sol";
import { VoucherVectorsConfig } from "./VoucherVectorsConfig.sol";

contract GenerateVoucherVectors is Script, VoucherVectorsConfig {
    struct Eip712Domain {
        string name;
        string version;
        uint256 chainId;
        address verifyingContract;
    }

    string private constant DOMAIN_TYPE =
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)";
    string private constant SEPARATOR = ",";
    uint8 private constant LEGACY_RECOVERY_OFFSET = 27;
    uint256 private constant COMPACT_PARITY_BIT = 255;
    uint256 private constant SIGNED_VOUCHER = 0;

    SnapflowEscrow private escrow;
    VectorHashing private hashing;

    function run() external {
        vm.chainId(VECTOR_CHAIN_ID);
        escrow = SnapflowEscrow(deployCode("SnapflowEscrow.sol:SnapflowEscrow", vectorConstructorArgs()));
        hashing = new VectorHashing();
        string memory json = _header();
        json = _join(json, _field("typeHashes", _typeHashes()));
        json = _join(json, _field("limits", _limits()));
        json = _join(json, _field("vouchers", _vouchers()));
        json = _join(json, _field("signerProofs", _signerProofs()));
        json = _join(json, _field("hostWithdrawals", _hostWithdrawals()));
        json = _join(json, _field("payoutAddresses", _payoutAddresses()));
        json = _join(json, _field("depositNonces", _depositNonces()));
        json = _join(json, _field("fees", _fees()));
        json = _join(json, _field("invalidVoucherSignatures", _invalidVoucherSignatures()));
        vm.writeJson(_object(json), VECTORS_PATH);
    }

    function _header() private view returns (string memory fields) {
        (, string memory name, string memory version,,,,) = escrow.eip712Domain();
        fields = _field("version", _number(VECTORS_VERSION));
        fields = _join(fields, _field("chainId", vm.toString(VECTOR_CHAIN_ID)));
        fields = _join(fields, _field("verifyingContract", _address(address(escrow))));
        fields = _join(fields, _field("depositRouter", _address(VECTOR_ROUTER)));
        fields = _join(fields, _field("domainName", _quoted(name)));
        fields = _join(fields, _field("domainVersion", _quoted(version)));
        fields = _join(fields, _field("markupBps", _number(VECTOR_MARKUP_BPS)));
        fields = _join(fields, _field("signer", _address(vm.addr(VECTOR_SIGNER_KEY))));
        fields = _join(fields, _field("signerKey", _word(bytes32(VECTOR_SIGNER_KEY))));
        fields = _join(fields, _field("host", _address(VECTOR_HOST)));
        fields = _join(fields, _field("hostKey", _word(bytes32(VECTOR_HOST_KEY))));
    }

    function _typeHashes() private pure returns (string memory) {
        string memory fields = _field("voucher", _word(EscrowHashing.VOUCHER_TYPEHASH));
        fields = _join(fields, _field("payoutAddress", _word(EscrowHashing.PAYOUT_ADDRESS_TYPEHASH)));
        fields = _join(fields, _field("hostWithdrawal", _word(EscrowHashing.HOST_WITHDRAWAL_TYPEHASH)));
        fields = _join(fields, _field("depositAuthorizationTag", _word(EscrowHashing.DEPOSIT_AUTHORIZATION_TAG)));
        return _object(fields);
    }

    function _limits() private pure returns (string memory) {
        string memory fields = _field("bpsDenominator", _number(EscrowLimits.BPS_DENOMINATOR));
        fields = _join(fields, _field("maxMarkupBps", _number(EscrowLimits.MAX_MARKUP_BPS)));
        fields = _join(fields, _field("relayerSettleWindow", _number(EscrowLimits.RELAYER_SETTLE_WINDOW)));
        fields = _join(fields, _field("hostExitWindow", _number(EscrowLimits.HOST_EXIT_WINDOW)));
        fields = _join(fields, _field("minWithdrawalDelay", _number(EscrowLimits.MIN_WITHDRAWAL_DELAY)));
        fields = _join(fields, _field("maxWithdrawalDelay", _number(EscrowLimits.MAX_WITHDRAWAL_DELAY)));
        fields = _join(fields, _field("minClaimWindow", _number(EscrowLimits.MIN_CLAIM_WINDOW)));
        fields = _join(fields, _field("maxClaimWindow", _number(EscrowLimits.MAX_CLAIM_WINDOW)));
        fields = _join(fields, _field("maxSignerThawPeriod", _number(EscrowLimits.MAX_SIGNER_THAW_PERIOD)));
        fields = _join(fields, _field("maxSignerLifetime", _number(EscrowLimits.MAX_SIGNER_LIFETIME)));
        fields = _join(fields, _field("minPayoutChangeDelay", _number(EscrowLimits.MIN_PAYOUT_CHANGE_DELAY)));
        fields = _join(fields, _field("maxPayoutChangeDelay", _number(EscrowLimits.MAX_PAYOUT_CHANGE_DELAY)));
        fields = _join(fields, _field("claimLimitWindow", _number(EscrowLimits.CLAIM_LIMIT_WINDOW)));
        fields = _join(fields, _field("minClaimLimit", _number(EscrowLimits.MIN_CLAIM_LIMIT)));
        fields = _join(fields, _field("signerBurstHours", _number(EscrowLimits.SIGNER_BURST_HOURS)));
        fields = _join(fields, _field("maxRelayFee", _number(EscrowLimits.MAX_RELAY_FEE)));
        fields = _join(fields, _field("minAutoTopUpInterval", _number(EscrowLimits.MIN_AUTO_TOP_UP_INTERVAL)));
        fields = _join(fields, _field("maxBatchSize", _number(EscrowLimits.MAX_BATCH_SIZE)));
        fields = _join(fields, _field("batchItemGas", _number(EscrowLimits.BATCH_ITEM_GAS)));
        fields = _join(fields, _field("batchItemGasRequired", _number(EscrowLimits.BATCH_ITEM_GAS_REQUIRED)));
        return _object(fields);
    }

    function _vouchers() private view returns (string memory entries) {
        (string[] memory names, Voucher[] memory vouchers) = vectorVouchers();
        for (uint256 i; i < vouchers.length; ++i) {
            Voucher memory voucher = vouchers[i];
            string memory fields = _field("name", _quoted(names[i]));
            fields = _join(fields, _field("customer", _address(voucher.customer)));
            fields = _join(fields, _field("host", _address(voucher.host)));
            fields = _join(fields, _field("salt", _word(voucher.salt)));
            fields = _join(fields, _field("cumulativeAmount", _number(voucher.cumulativeAmount)));
            fields = _join(fields, _field("timestamp", _number(voucher.timestamp)));
            fields = _join(fields, _field("metadata", _word(voucher.metadata)));
            fields = _join(fields, _field("channelId", _word(hashing.channelIdOf(voucher, address(escrow)))));
            fields = _join(fields, _signed(_voucherDigest(voucher), VECTOR_SIGNER_KEY));
            entries = _append(entries, i, _object(fields));
        }
        return _array(entries);
    }

    function _signerProofs() private view returns (string memory entries) {
        (string[] memory names, address[] memory customers, uint256[] memory deadlines) = vectorSignerProofs();
        for (uint256 i; i < customers.length; ++i) {
            string memory fields = _field("name", _quoted(names[i]));
            fields = _join(fields, _field("customer", _address(customers[i])));
            fields = _join(fields, _field("deadline", _number(deadlines[i])));
            bytes32 digest = EscrowHashing.signerProofDigest(address(escrow), deadlines[i], customers[i]);
            fields = _join(fields, _signed(digest, VECTOR_SIGNER_KEY));
            entries = _append(entries, i, _object(fields));
        }
        return _array(entries);
    }

    function _hostWithdrawals() private view returns (string memory entries) {
        (string[] memory names, HostWithdrawal[] memory withdrawals) = vectorHostWithdrawals();
        for (uint256 i; i < withdrawals.length; ++i) {
            HostWithdrawal memory withdrawal = withdrawals[i];
            string memory fields = _field("name", _quoted(names[i]));
            fields = _join(fields, _field("host", _address(withdrawal.host)));
            fields = _join(fields, _field("relayer", _address(withdrawal.relayer)));
            fields = _join(fields, _field("relayFee", _number(withdrawal.relayFee)));
            fields = _join(fields, _field("nonce", _number(withdrawal.nonce)));
            fields = _join(fields, _field("deadline", _number(withdrawal.deadline)));
            bytes32 digest = _typedDigest(hashing.hostWithdrawalStructHash(withdrawal));
            fields = _join(fields, _signed(digest, VECTOR_HOST_KEY));
            entries = _append(entries, i, _object(fields));
        }
        return _array(entries);
    }

    function _payoutAddresses() private view returns (string memory entries) {
        (string[] memory names, PayoutAddressVector[] memory changes) = vectorPayoutAddresses();
        for (uint256 i; i < changes.length; ++i) {
            PayoutAddressVector memory change = changes[i];
            string memory fields = _field("name", _quoted(names[i]));
            fields = _join(fields, _field("host", _address(change.host)));
            fields = _join(fields, _field("payout", _address(change.payout)));
            fields = _join(fields, _field("nonce", _number(change.nonce)));
            fields = _join(fields, _field("deadline", _number(change.deadline)));
            bytes32 digest = _typedDigest(
                hashing.payoutAddressStructHash(change.host, change.payout, change.nonce, change.deadline)
            );
            fields = _join(fields, _signed(digest, VECTOR_HOST_KEY));
            entries = _append(entries, i, _object(fields));
        }
        return _array(entries);
    }

    function _depositNonces() private view returns (string memory entries) {
        (string[] memory names, DepositNonceVector[] memory deposits) = vectorDepositNonces();
        for (uint256 i; i < deposits.length; ++i) {
            DepositNonceVector memory deposit = deposits[i];
            string memory fields = _field("name", _quoted(names[i]));
            fields = _join(fields, _field("payer", _address(deposit.payer)));
            fields = _join(fields, _field("customer", _address(deposit.customer)));
            fields = _join(fields, _field("relayer", _address(deposit.relayer)));
            fields = _join(fields, _field("amount", _number(deposit.amount)));
            fields = _join(fields, _field("relayFee", _number(deposit.relayFee)));
            fields = _join(fields, _field("validAfter", _number(deposit.validAfter)));
            fields = _join(fields, _field("validBefore", _number(deposit.validBefore)));
            fields = _join(fields, _field("salt", _word(deposit.salt)));
            fields = _join(fields, _field("nonce", _word(vectorDepositNonce(deposit))));
            entries = _append(entries, i, _object(fields));
        }
        return _array(entries);
    }

    function _fees() private view returns (string memory entries) {
        (string[] memory names, FeeVector[] memory fees) = vectorFees();
        for (uint256 i; i < fees.length; ++i) {
            FeeVector memory fee = fees[i];
            string memory fields = _field("name", _quoted(names[i]));
            fields = _join(fields, _field("claimedBefore", _number(fee.claimedBefore)));
            fields = _join(fields, _field("claimedAfter", _number(fee.claimedAfter)));
            uint256 platformFee = hashing.feeBetween(fee.claimedBefore, fee.claimedAfter, VECTOR_MARKUP_BPS);
            fields = _join(fields, _field("fee", _number(platformFee)));
            entries = _append(entries, i, _object(fields));
        }
        return _array(entries);
    }

    function _invalidVoucherSignatures() private returns (string memory) {
        (, Voucher[] memory vouchers) = vectorVouchers();
        Voucher memory voucher = vouchers[SIGNED_VOUCHER];
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(VECTOR_SIGNER_KEY, _voucherDigest(voucher));
        uint8 recoveryId = v - LEGACY_RECOVERY_OFFSET;
        uint8 otherV = recoveryId == 0 ? LEGACY_RECOVERY_OFFSET + 1 : LEGACY_RECOVERY_OFFSET;
        bytes32 highS = bytes32(SECP256K1_ORDER - uint256(s));
        bytes32 compactS = bytes32(uint256(s) | (uint256(recoveryId) << COMPACT_PARITY_BIT));

        vm.chainId(OTHER_CHAIN_ID);
        (uint8 otherChainV, bytes32 otherChainR, bytes32 otherChainS) =
            vm.sign(VECTOR_SIGNER_KEY, _voucherDigest(voucher));
        vm.chainId(VECTOR_CHAIN_ID);

        string memory entries = _invalid("s in the upper half of the curve order", abi.encodePacked(r, highS, otherV));
        entries = _join(entries, _invalid("recovery id 0 or 1", abi.encodePacked(r, s, recoveryId)));
        entries = _join(entries, _invalid("64-byte compact signature", abi.encodePacked(r, compactS)));
        entries = _join(
            entries, _invalid("signed for another chain", abi.encodePacked(otherChainR, otherChainS, otherChainV))
        );
        return _array(entries);
    }

    function _voucherDigest(Voucher memory voucher) private view returns (bytes32) {
        return _typedDigest(hashing.voucherStructHash(voucher));
    }

    function _typedDigest(bytes32 structHash) private view returns (bytes32) {
        (, string memory name, string memory version,,,,) = escrow.eip712Domain();
        bytes32 domainSeparator =
            vm.eip712HashStruct(DOMAIN_TYPE, abi.encode(Eip712Domain(name, version, block.chainid, address(escrow))));
        return MessageHashUtils.toTypedDataHash(domainSeparator, structHash);
    }

    function _invalid(string memory name, bytes memory signature) private pure returns (string memory) {
        string memory fields = _field("name", _quoted(name));
        fields = _join(fields, _field("voucher", _number(SIGNED_VOUCHER)));
        fields = _join(fields, _field("signature", _quoted(vm.toString(signature))));
        return _object(fields);
    }

    function _signed(bytes32 digest, uint256 key) private pure returns (string memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return
            _join(_field("digest", _word(digest)), _field("signature", _quoted(vm.toString(abi.encodePacked(r, s, v)))));
    }

    function _append(string memory entries, uint256 index, string memory entry) private pure returns (string memory) {
        return index == 0 ? entry : _join(entries, entry);
    }

    function _join(string memory head, string memory tail) private pure returns (string memory) {
        return string.concat(head, SEPARATOR, tail);
    }

    function _object(string memory fields) private pure returns (string memory) {
        return string.concat("{", fields, "}");
    }

    function _array(string memory entries) private pure returns (string memory) {
        return string.concat("[", entries, "]");
    }

    function _field(string memory name, string memory value) private pure returns (string memory) {
        return string.concat(_quoted(name), ":", value);
    }

    function _address(address account) private pure returns (string memory) {
        return _quoted(vm.toString(account));
    }

    function _word(bytes32 word) private pure returns (string memory) {
        return _quoted(vm.toString(word));
    }

    function _number(uint256 value) private pure returns (string memory) {
        return _quoted(vm.toString(value));
    }

    function _quoted(string memory value) private pure returns (string memory) {
        return string.concat("\"", value, "\"");
    }
}
