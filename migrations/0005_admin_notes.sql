-- Admin reply on reviews and internal notes on customer requests.
ALTER TABLE reviews ADD COLUMN admin_reply TEXT;
ALTER TABLE customer_requests ADD COLUMN notes TEXT;
