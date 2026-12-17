"""Next QOIN policy candidate, isolated from LAB12 and upstream consensus."""
ATOMS = 10**12
CAP = 33_000_000_082_419_910_000  # exact owner-specified cap, 12 decimals
INITIAL = 13_375_000_000_000
TAIL = 2_250_000_000_000
BLOCK_SECONDS = 300

def reward(issued: int) -> int:
    if type(issued) is not int or not 0 <= issued <= CAP:
        raise ValueError("invalid lifetime issuance")
    remaining = CAP - issued
    return min(remaining, max(TAIL, INITIAL * remaining // CAP))

def encode_amount(value: int) -> bytes:
    if type(value) is not int or not 0 <= value <= CAP:
        raise ValueError("invalid amount")
    return value.to_bytes(16, "big")

def decode_amount(raw: bytes) -> int:
    if type(raw) is not bytes or len(raw) != 16:
        raise ValueError("invalid amount encoding")
    value = int.from_bytes(raw, "big")
    if value > CAP:
        raise ValueError("amount above cap")
    return value
