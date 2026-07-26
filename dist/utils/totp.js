"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateTOTPSecret = exports.verifyTOTP = exports.generateTOTP = exports.decodeBase32 = void 0;
const crypto_1 = __importDefault(require("crypto"));
const decodeBase32 = (base32) => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const clean = base32.toUpperCase().replace(/=+$/, '');
    const bytes = [];
    let bits = 0;
    let value = 0;
    for (let i = 0; i < clean.length; i++) {
        const idx = alphabet.indexOf(clean[i]);
        if (idx === -1)
            throw new Error('Invalid base32 character');
        value = (value << 5) | idx;
        bits += 5;
        if (bits >= 8) {
            bytes.push((value >> (bits - 8)) & 0xff);
            bits -= 8;
        }
    }
    return Buffer.from(bytes);
};
exports.decodeBase32 = decodeBase32;
const generateTOTP = (secret, timeOffsetSteps = 0) => {
    const key = (0, exports.decodeBase32)(secret);
    const epoch = Math.floor(Date.now() / 1000);
    const counter = Math.floor(epoch / 30) + timeOffsetSteps;
    const counterBuf = Buffer.alloc(8);
    counterBuf.writeUInt32BE(0, 0);
    counterBuf.writeUInt32BE(counter, 4);
    const hmac = crypto_1.default.createHmac('sha1', key);
    hmac.update(counterBuf);
    const hmacResult = hmac.digest();
    const offset = hmacResult[hmacResult.length - 1] & 0xf;
    const binary = ((hmacResult[offset] & 0x7f) << 24) |
        ((hmacResult[offset + 1] & 0xff) << 16) |
        ((hmacResult[offset + 2] & 0xff) << 8) |
        (hmacResult[offset + 3] & 0xff);
    const otp = binary % 1000000;
    return otp.toString().padStart(6, '0');
};
exports.generateTOTP = generateTOTP;
const verifyTOTP = (secret, token, window = 1) => {
    for (let i = -window; i <= window; i++) {
        if ((0, exports.generateTOTP)(secret, i) === token)
            return true;
    }
    return false;
};
exports.verifyTOTP = verifyTOTP;
const generateTOTPSecret = () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const bytes = crypto_1.default.randomBytes(20);
    let base32 = '';
    let value = 0;
    let bits = 0;
    for (let i = 0; i < bytes.length; i++) {
        value = (value << 8) | bytes[i];
        bits += 8;
        while (bits >= 5) {
            base32 += alphabet[(value >> (bits - 5)) & 0x1f];
            bits -= 5;
        }
    }
    if (bits > 0) {
        base32 += alphabet[(value << (5 - bits)) & 0x1f];
    }
    return base32;
};
exports.generateTOTPSecret = generateTOTPSecret;
