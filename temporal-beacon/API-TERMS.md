# Temporal Beacon API terms (draft)

These terms cover the live beacon at temporal.finux.tech/beacon. The code itself is MIT licensed; see LICENSE.

**Free use.** Anyone may read blocks, verify stamps and sign stamps for personal or non-commercial use, within the free limit (30 signed stamps an hour per network). No account is needed.

**Commercial use.** Companies that sign stamps as part of a product or service, or above the free limit, need a company API key. A key is personal to the company that bought it; don't publish it.

**Everything signed is permanent and public.** Blocks, stamps, Mandela log entries and reveals are append-only and can't be edited or deleted, by you or by the beacon. Don't sign anything you aren't allowed to publish. fOTR-sealed text is encrypted on your device; the beacon only stores the sealed copy and a commitment, and can't read it.

**What a stamp proves.** A stamp proves that a key signed a message after a given block existed and before the beacon received it. It does not prove who holds the key, and it does not prove that anyone travelled in time.

**No warranty.** The beacon is offered as is, with no promise that it stays up or keeps any particular feature.
