import subprocess
import sys
import porw

def main():
    header = b"WNA1\x00\x01" + bytes(186)
    expected = porw.commitment(header).hex()
    actual = subprocess.check_output([sys.argv[1], "vector"], text=True).strip()
    if actual != expected:
        raise SystemExit("PoRW mismatch: " + actual + " != " + expected)
    print("PoRW parity:", actual)

if __name__ == "__main__":
    main()
