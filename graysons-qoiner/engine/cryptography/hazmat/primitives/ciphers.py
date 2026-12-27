"""The one piece of the cryptography package that xboxsave.py calls, AES-256-CTR, done by @noble/ciphers in the page."""
from types import SimpleNamespace

import qoiner_js                      # registered by save-worker.js


class _Ctr:
    def __init__(self, key, counter):
        self.key, self.counter, self.done = key, counter, False

    def update(self, data):
        if self.done:
            raise ValueError('one update per cipher')
        self.done = True
        return bytes(qoiner_js.ctr(self.key, self.counter, data))

    def finalize(self):
        return b''


class Cipher:
    def __init__(self, algorithm, mode):
        self.key, self.counter = algorithm, mode

    def encryptor(self):
        return _Ctr(self.key, self.counter)


algorithms = SimpleNamespace(AES=bytes)
modes = SimpleNamespace(CTR=bytes)
