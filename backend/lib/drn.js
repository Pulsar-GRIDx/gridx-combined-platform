// GRIDx DRN (STS Decoder Reference Number) helpers.
//
// Format used by every GRIDx meter (firmware lib/sts_certified/decoder.cpp,
// get_decoder_reference_number): 13 digits =
//   4-digit STS manufacturer code | 8-digit serial | 1 Luhn check digit.
// GRIDx's allocated manufacturer code is 0260. The serial is the low 24 bits
// of the meter's ESP32 Wi-Fi MAC (0..16777215), so it is derived, not allocated.
'use strict';

const GRIDX_MFR_CODE = '0260';
const SERIAL_MAX = 0xFFFFFF; // 24-bit MAC-derived serial

function luhnCheckDigit(first12) {
  let sum = 0;
  for (let i = first12.length - 1, dbl = true; i >= 0; i--, dbl = !dbl) {
    let d = first12.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

function build(mfrCode, serial) {
  const n = Number(serial);
  if (!/^\d{4}$/.test(String(mfrCode))) throw new Error('manufacturer code must be 4 digits');
  if (!Number.isInteger(n) || n < 0 || n > 99999999) throw new Error('serial must be 0..99999999');
  const first12 = String(mfrCode) + String(n).padStart(8, '0');
  return first12 + luhnCheckDigit(first12);
}

// Same derivation as the firmware: serial = low 3 bytes of the Wi-Fi STA MAC.
function fromMac(mac, mfrCode = GRIDX_MFR_CODE) {
  const hex = String(mac || '').replace(/[^0-9a-f]/gi, '');
  if (hex.length !== 12) throw new Error('MAC must be 6 bytes');
  return build(mfrCode, parseInt(hex.slice(6), 16));
}

function check(drn) {
  const s = String(drn || '');
  const problems = [];
  if (!/^\d{13}$/.test(s)) return { valid: false, gridx: false, problems: ['DRN must be 13 digits'] };
  if (luhnCheckDigit(s.slice(0, 12)) !== s[12]) problems.push('Luhn check digit is wrong');
  const mfr = s.slice(0, 4);
  const serial = Number(s.slice(4, 12));
  const gridx = mfr === GRIDX_MFR_CODE;
  if (!gridx) problems.push('manufacturer code ' + mfr + ' is not the GRIDx code ' + GRIDX_MFR_CODE);
  if (gridx && serial > SERIAL_MAX) problems.push('serial is outside the 24-bit MAC-derived range');
  return { valid: problems.length === 0, luhnOk: luhnCheckDigit(s.slice(0, 12)) === s[12], gridx: gridx,
    manufacturerCode: mfr, serial: serial, problems: problems };
}

module.exports = { GRIDX_MFR_CODE, SERIAL_MAX, luhnCheckDigit, build, fromMac, check };
