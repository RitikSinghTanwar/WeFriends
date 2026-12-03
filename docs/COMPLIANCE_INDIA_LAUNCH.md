# India Launch Privacy & Compliance Readiness Checklist

> [!IMPORTANT]
> **Status:** Engineering controls implemented for MVP. **Formal legal review by qualified Indian counsel is mandatory before public release.**

---

## 1. Digital Personal Data Protection Act, 2023 (DPDPA) & DPDP Rules, 2025
| Requirement | Engineering Implementation | Pre-Launch Legal Sign-Off |
|---|---|---|
| **Notice & Explicit Consent** | `register` requires explicit `acceptPolicies` and stores timestamped `consents` (`TERMS`, `PRIVACY`, `AGE_18_PLUS`). Location sharing uses separate foreground opt-in (`location_sharing_preferences`). | [ ] Counsel review of Privacy Notice & itemized consent wording |
| **Purpose Limitation & Data Minimization** | Exact GPS stored only in `user_locations` with automatic TTL (`expires_at`), never exposed to peers. EXIF/GPS metadata stripped from all uploaded images (`ImageIO` re-encoding). | [ ] Verify retention durations & auto-purge cron policy |
| **Right to Correction & Erasure** | Users can update profile/privacy/notification settings (`PUT /api/v1/users/me/*`), deactivate (`POST /api/v1/auth/deactivate`), or permanently anonymize/delete (`DELETE /api/v1/auth/account`). | [ ] Confirm backup-window erasure SLA & legal hold exceptions |
| **18+ Adult-Only Service** | Server-side 18+ DOB gate in `AuthService.register` and client-side Zod check. No minor accounts permitted in MVP. | [ ] Counsel sign-off on age assurance sufficiency |
| **Grievance Redressal** | In-app `POST /api/v1/reports`, user blocking (`POST /api/v1/blocks/{id}`), moderation triage (`/admin`), and immutable `audit_logs`. | [ ] Publish Grievance Officer name, email & SLA on `/privacy` & `/terms` |

---

## 2. Information Technology Act, 2000 & IT (Intermediary Guidelines) Rules
- **Content & Account Moderation:** `reports` -> `moderation_actions` (`WARN`, `SUSPEND`, `BAN`, `RESTORE`, `REMOVE_CONTENT`) with token revocation (`AuthModerationListener`) and `audit_logs`.
- **Canonical Brand & Entity Naming:** Confirm customer-facing legal entity name (`We Friends` vs `Near Me Friends`) on [privacy/page.tsx](file:///c:/Users/ritik/OneDrive/Desktop/WeFriends/frontend/src/app/(public)/privacy/page.tsx) and [terms/page.tsx](file:///c:/Users/ritik/OneDrive/Desktop/WeFriends/frontend/src/app/(public)/terms/page.tsx) prior to public launch.
