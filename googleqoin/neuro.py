"""Optional local signal experiment. A threshold crossing cannot establish intent."""
import os
import sys
import time

import numpy as np
from brainflow.board_shim import BoardIds, BoardShim, BrainFlowInputParams


def sustained_alpha(samples, rate):
    """Two baseline seconds, then two consecutive seconds at twice baseline power."""
    signal = np.asarray(samples, dtype=float)
    if rate < 32 or signal.ndim != 1 or not np.isfinite(signal).all():
        return False
    seconds = len(signal) // rate
    if seconds < 4:
        return False
    windows = signal[:seconds * rate].reshape(seconds, rate)
    centered = windows - windows.mean(axis=1, keepdims=True)
    spectrum = np.fft.rfft(centered * np.hanning(rate), axis=1)
    power = np.sum(np.abs(spectrum[:, 8:14]) ** 2, axis=1) / rate**2
    if not np.isfinite(power).all() or min(power[:2]) < 1e-8:
        return False
    high = power[2:] >= 2 * power[:2].mean()
    return bool(np.any(high[:-1] & high[1:]))


def confirm(board_id=BoardIds.SYNTHETIC_BOARD.value):
    params = BrainFlowInputParams()
    params.timeout = 5
    if board_id != BoardIds.SYNTHETIC_BOARD.value:
        params.serial_port = os.environ.get("GQ_SERIAL_PORT", "")
    rate = BoardShim.get_sampling_rate(board_id)
    channel = BoardShim.get_eeg_channels(board_id)[0]
    board = BoardShim(board_id, params)
    board.prepare_session()
    try:
        board.start_stream()
        try:
            deadline = time.monotonic() + 6
            while time.monotonic() < deadline:
                if board.get_board_data_count() >= 4 * rate:
                    return sustained_alpha(board.get_board_data(4 * rate)[channel], rate)
                time.sleep(0.05)
            return False
        finally:
            board.stop_stream()
    finally:
        board.release_session()


if __name__ == "__main__":
    sys.exit(0 if confirm(int(sys.argv[1])) else 1)
