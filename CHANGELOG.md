# Changelog

## 1.1.0 (2026-12-19)

### Fixed
- Choosing the other basis or tracking category soon after loading showed an error. The page now counts down and loads the figures by itself.
- Sign-in guesses sent at the same moment could pass the limit of five attempts. Each attempt is now claimed in the database before it is answered, and several codes together allow at most 15 attempts in 15 minutes.
- When Xero answers 429, the remaining calls are skipped and Xero is not called again until its `Retry-After` has passed.
- An extract with a temporary gap in a smaller report is no longer reused for four hours.

### Added
- Automatic tests on GitHub, three more unit tests and four more end-to-end checks, including renewal of an expired access token
- Animated tour, shorter README and smaller images

## 1.0.0 (2026-12-19)

First public version.

- n8n webhooks serving a dashboard and its API, with Xero as the only financial source
- Eight financial views, accrual and cash basis, tracking categories detected from Xero
- Emailed sign-in codes, roles and an audit log
- Stored extracts and a monthly check against Xero's own profit
- Demo and setup workflows, synthetic data, CSV export, unit and end-to-end tests
