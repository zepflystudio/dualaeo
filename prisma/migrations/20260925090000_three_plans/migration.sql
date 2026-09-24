-- Three public plans at 99 / 499 / 999. The audit and the top tier stay in the
-- table so existing customers keep working, but leave the public pricing page.
UPDATE "Plan" SET "isPublic" = false WHERE key IN ('audit', 'dominate');
UPDATE "Plan" SET "isPublic" = true, "group" = 'DIY' WHERE key IN ('starter', 'pro', 'growth');
UPDATE "Plan" SET "sortOrder" = 3 WHERE key = 'growth';

-- Monthly prices. Yearly is ten times monthly (two months free).
WITH new_prices(plan_key, currency, amount) AS (
  VALUES
    ('starter','USD',99),   ('pro','USD',499),   ('growth','USD',999),
    ('starter','GBP',79),   ('pro','GBP',399),   ('growth','GBP',799),
    ('starter','CAD',139),  ('pro','CAD',699),   ('growth','CAD',1399),
    ('starter','AUD',149),  ('pro','AUD',749),   ('growth','AUD',1499),
    ('starter','EUR',89),   ('pro','EUR',459),   ('growth','EUR',919),
    ('starter','AED',365),  ('pro','AED',1835),  ('growth','AED',3669)
)
UPDATE "PlanPrice" pp
SET amount = CASE WHEN pp.interval = 'YEAR' THEN np.amount * 10 ELSE np.amount END
FROM new_prices np
JOIN "Plan" p ON p.key = np.plan_key
WHERE pp."planId" = p.id
  AND pp.currency = np.currency
  AND pp.interval IN ('MONTH', 'YEAR');
