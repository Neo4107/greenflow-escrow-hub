# Rooted — task roadmap

## Open tasks (waiting on user)
1. **Courier Guy integration verification**: provider ID is saved and checkout now collects the buyer's delivery address; verify a live quote with a seller pickup address, then add automatic waybill tracking.
2. **End-to-end real order**: blocked by a real seller pickup address and PAYSTACK_SECRET_KEY (not saved yet); test listing → checkout → payment → waybill → delivered.
3. **PAYSTACK_SECRET_KEY** (user to supply) → live payments, refunds.
4. **Email sender domain** not configured → approval email, admin alert email.
5. **Admin alert email address** (user to supply).
6. **Real seller + product listings** (user content).
7. One unselected security scan finding — mention, do not fix.

## Done (recent)
- Checkout collects the shopper's street, suburb, city, province and postal code for Courier Guy pricing; a quote is cleared whenever the address or quantity changes.
- Delivery fee from parcel weight/L×W×H÷5000, sellers enter parcel size per listing.
- Reviews on product pages (verified buyers only, one per item, editable).
- Refund webhook + dispute refund tracking; Fynbos & Clay test data deleted.
- Selected security fixes: seller-controlled product approval blocked; reviews limited to approved listings; product photos owner-scoped with short-lived server-signed links.
- Security findings lov_finding_c32d4554c1571eda, lov_finding_e0baaff47f63086e, lov_finding_e6ae16d118180b1e fixed; js-yaml bumped.
