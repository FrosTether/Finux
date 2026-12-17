"""Reference only, not activated network consensus."""
from datetime import date, timedelta
from calendar import monthrange
from hashlib import shake_256
ATOMS = 10**12
CAP = 33_000_000 * ATOMS
INITIAL = 13_370_133_700_000
TAIL = 1_337_013_370_000  # proposed floor, not activated
BLOCK_SECONDS = 300
PHASE_SECONDS = (136, 8, 156)
def epoch_boundary(previous: date) -> date:
    month = previous.year * 12 + previous.month - 1 + 68
    y, m = divmod(month, 12)
    m += 1
    return date(y,m,min(previous.day,monthrange(y,m)[1])) + timedelta(days=1)
def reward(issued: int, epoch: int) -> tuple[int,int,int]:
    if type(issued) is not int or type(epoch) is not int or not 0 <= issued <= CAP or epoch < 0:
        raise ValueError('invalid consensus input')
    subsidy = min(CAP-issued,max(TAIL,INITIAL >> min(epoch,INITIAL.bit_length())))
    storage = subsidy // 10
    return subsidy,subsidy-storage,storage
def challenge(chain: bytes, previous: bytes, height: int, epoch: int) -> bytes:
    if len(chain)!=32 or len(previous)!=64 or not 0 <= height < 2**64 or not 0 <= epoch < 2**64:
        raise ValueError('invalid challenge input')
    return shake_256(b'FINUX/Q1337/CHALLENGE/V1\x00'+chain+previous+height.to_bytes(8,'big')+epoch.to_bytes(8,'big')).digest(64)
def mode(seed: bytes) -> int:
    if len(seed)!=64: raise ValueError('invalid seed')
    for i in range(2**32):
        for b in shake_256(b'FINUX/Q1337/MODE/V1\x00'+seed+i.to_bytes(4,'big')).digest(32):
            if b < 252: return (174,285,396,417,528,639,741,852,963)[b%9]
    raise RuntimeError('mode derivation exhausted')
