"""Experimental PoRW v1 reference; not activated consensus."""
import hashlib
import hmac
import struct
import wave
from omega_resonance import sine, TONES

RATE = 8000
SAMPLES = 8000
DOMAIN = b"FINUX/WAVENOTE/PORW/V1\x00"

def seed(header):
    # Exact candidate header minus its final u64 nonce, per WNA1 draft.
    if type(header) is not bytes or len(header) != 192 or header[:6] != b"WNA1\x00\x01":
        raise ValueError("invalid WNA1 header")
    return hashlib.sha3_512(DOMAIN + b"seed\x00" + header[:-8]).digest()

def pcm(header):
    s = seed(header)
    carrier = TONES[int.from_bytes(s[:8], "big") % len(TONES)]
    phase = int.from_bytes(s[8:12], "big")
    step = (carrier << 32) // RATE
    return b"".join(struct.pack("<h", sine(phase + i * step)) for i in range(SAMPLES))

def commitment(header):
    return hashlib.sha3_512(DOMAIN + b"pcm\x00" + seed(header) + pcm(header)).digest()

def work_input(header):
    # Feed these exact bytes to the approved PoW adapter; not a PoW itself.
    return DOMAIN + b"work\x00" + header + commitment(header)

def verify(header, claimed, target, pow_fn):
    if type(claimed) is not bytes or len(claimed) != 64 or type(target) is not int or not 1 <= target < 2**256:
        return False
    try:
        if not hmac.compare_digest(commitment(header), claimed):
            return False
        result = pow_fn(work_input(header))
        return type(result) is bytes and len(result) == 32 and int.from_bytes(result, "big") <= target
    except (ValueError, TypeError):
        return False

def export_wav(path, header):
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        out.writeframes(pcm(header))
