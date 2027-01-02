import importlib.util
import unittest
from unittest.mock import patch


@unittest.skipUnless(importlib.util.find_spec("brainflow"), "optional BrainFlow not installed")
class SignalTests(unittest.TestCase):
    def test_detector(self):
        import numpy as np
        from googleqoin.neuro import sustained_alpha

        rate = 250
        time = np.arange(rate) / rate
        wave = np.sin(2 * np.pi * 10 * time)
        loud = wave * 4
        outside = np.sin(2 * np.pi * 23 * time) * 5
        self.assertTrue(sustained_alpha(np.concatenate([wave, wave, loud, loud]), rate))
        for samples in (np.zeros(rate * 4), np.tile(wave, 4), np.full(rate * 4, np.nan),
                        np.concatenate([wave, wave, loud, wave]),
                        np.concatenate([wave, wave, outside, outside])):
            self.assertFalse(sustained_alpha(samples, rate))

    def test_synthetic_capture_reaches_detector(self):
        from googleqoin import neuro

        with patch.object(neuro, "sustained_alpha", wraps=neuro.sustained_alpha) as detector:
            self.assertIsInstance(neuro.confirm(), bool)
            detector.assert_called_once()
            samples, rate = detector.call_args.args
            self.assertEqual(len(samples), rate * 4)
