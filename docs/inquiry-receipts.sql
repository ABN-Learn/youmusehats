-- Dedicated D1 binding INQUIRY_RECEIPTS. No customer fields.
CREATE TABLE IF NOT EXISTS inquiry_receipts (
  reference TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('sending','accepted','uncertain')),
  created_at INTEGER NOT NULL
);
-- Keep references as dedupe tombstones. Never automatically delete ambiguous
-- sending/uncertain records: email might have been delivered. Resolve privately.
