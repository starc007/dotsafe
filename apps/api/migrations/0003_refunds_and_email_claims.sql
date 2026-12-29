-- Refunds by id, so a delivery that's retried counts once, and one that
-- arrives before its payment isn't lost. purchases.refunded_amount is their sum.
CREATE TABLE refunds (
  refund_id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL,
  -- In the currency's smallest unit; NULL refunds the whole payment.
  amount INTEGER,
  refunded_at TEXT NOT NULL
);
CREATE INDEX refunds_payment ON refunds (payment_id);

-- Refunds recorded so far, as one row per payment.
INSERT INTO refunds (refund_id, payment_id, amount, refunded_at)
SELECT 'before-0003:' || payment_id, payment_id, refunded_amount, COALESCE(refunded_at, paid_at)
FROM purchases WHERE refunded_amount IS NOT NULL;

-- When a send started. emailed_at now means the email went out; until then a
-- claim that's too old was abandoned, and a retry may send again.
ALTER TABLE licenses ADD COLUMN email_claimed_at TEXT;
