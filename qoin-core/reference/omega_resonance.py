"""Optional public stereo audio receipt; never a consensus validator."""
import hashlib
import struct
import wave
import hmac

RATE = 8000
SECONDS = 300
SEGMENT = 30
TONES = (174,285,396,417,528,639,741,852,963)
PULSES = {"delta":400, "theta":783, "alpha":1111}  # hundredths Hz
DOMAIN = b"FINUX/QOIN/OMEGA/AUDIO/V1\x00"
# Committed quarter-wave integer samples, expanded by symmetry.
QUARTER = (0,50,101,151,201,251,302,352,402,452,502,553,603,653,703,753,803,853,903,953,1003,1053,1102,1152,1202,1252,1301,1351,1401,1450,1499,1549,1598,1647,1697,1746,1795,1844,1893,1942,1990,2039,2088,2136,2185,2233,2282,2330,2378,2426,2474,2522,2570,2617,2665,2712,2760,2807,2854,2901,2948,2995,3042,3088,3135,3181,3228,3274,3320,3366,3411,3457,3503,3548,3593,3638,3683,3728,3773,3817,3862,3906,3950,3994,4038,4081,4125,4168,4212,4255,4297,4340,4383,4425,4467,4509,4551,4593,4634,4676,4717,4758,4799,4840,4880,4920,4960,5000,5040,5080,5119,5158,5197,5236,5274,5313,5351,5389,5427,5464,5501,5539,5575,5612,5649,5685,5721,5757,5793,5828,5863,5898,5933,5968,6002,6036,6070,6104,6137,6170,6203,6236,6268,6300,6333,6364,6396,6427,6458,6489,6519,6550,6580,6610,6639,6669,6698,6726,6755,6783,6811,6839,6867,6894,6921,6948,6974,7001,7027,7052,7078,7103,7128,7152,7177,7201,7225,7248,7272,7295,7317,7340,7362,7384,7405,7427,7448,7469,7489,7509,7529,7549,7568,7588,7606,7625,7643,7661,7679,7696,7713,7730,7746,7763,7779,7794,7809,7825,7839,7854,7868,7882,7895,7909,7921,7934,7946,7959,7970,7982,7993,8004,8014,8025,8035,8044,8054,8063,8071,8080,8088,8096,8103,8111,8117,8124,8130,8136,8142,8147,8153,8157,8162,8166,8170,8173,8177,8180,8182,8184,8186,8188,8190,8191,8191,8192,8192)
def sine(phase):
    idx = (phase & 0xffffffff) >> 22
    q, i = divmod(idx,256)
    return (QUARTER[i] if q==0 else QUARTER[256-i] if q==1 else
            -QUARTER[i] if q==2 else -QUARTER[256-i])

def identity(chain, block, height, band):
    if type(chain) is not bytes or len(chain)!=32 or type(block) is not bytes or len(block)!=32:
        raise ValueError("invalid chain or block ID")
    if type(height) is not int or not 0<=height<2**64 or band not in PULSES:
        raise ValueError("invalid height or band")
    return DOMAIN+chain+block+height.to_bytes(8,"big")+band.encode("ascii")+b"\x00"

def tones(chain, block, height):
    base = identity(chain,block,height,"delta")
    counter = 0
    while counter < 2**32:
        for b in hashlib.shake_256(base+b"tones\x00"+counter.to_bytes(4,"big")).digest(64):
            if b<252:
                yield TONES[b%9]
        counter += 1

def chunks(chain, block, height, band):
    identity(chain,block,height,band)
    seq=tones(chain,block,height)
    left=right=pulse=0
    pulse_step=(PULSES[band]<<32)//(100*RATE)
    left_step=(220<<32)//RATE
    for second in range(SECONDS):
        if second%SEGMENT==0:
            right_step=(next(seq)<<32)//RATE
        data=bytearray(RATE*4)
        for i in range(RATE):
            # 220 Hz carrier with modulation from 25% to 75% amplitude.
            l=sine(left)*(16384+sine(pulse))//32768
            struct.pack_into("<hh",data,4*i,l,sine(right)//2)
            left=(left+left_step)&0xffffffff
            right=(right+right_step)&0xffffffff
            pulse=(pulse+pulse_step)&0xffffffff
        yield bytes(data)

def write(path,chain,block,height,band):
    digest=hashlib.sha3_512(identity(chain,block,height,band))
    with wave.open(str(path),"wb") as out:
        out.setparams((2,2,RATE,0,"NONE","not compressed"))
        for chunk in chunks(chain,block,height,band):
            digest.update(chunk)
            out.writeframesraw(chunk)
    return digest.hexdigest()

def verify(path,chain,block,height,band):
    try:
        identity(chain,block,height,band)
        with wave.open(str(path),"rb") as src:
            if (src.getnchannels(),src.getsampwidth(),src.getframerate(),src.getnframes(),src.getcomptype()) != (2,2,RATE,RATE*SECONDS,"NONE"):
                return False
            for expected in chunks(chain,block,height,band):
                if not hmac.compare_digest(src.readframes(RATE),expected):
                    return False
            return True
    except (OSError,ValueError,TypeError,EOFError,wave.Error):
        return False
